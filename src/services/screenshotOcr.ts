import Tesseract from 'tesseract.js';

import {
  detectSubjectFromText,
  extractRecognizedTasks,
  normalizeRecognizedHomeworkText,
  type RecognizedTaskItem,
} from '../domain/ocr';
import type { Subject } from '../domain/task';

export interface OcrProgress {
  progress: number;
  message: string;
}

export interface ScreenshotOcrResult {
  text: string;
  subject: Subject | null;
  confidence: number;
  items?: RecognizedTaskItem[];
}

export interface ScreenshotOcrService {
  recognize(
    file: File,
    onProgress?: (progress: OcrProgress) => void,
  ): Promise<ScreenshotOcrResult>;
}

export type ScreenshotOcrErrorCode =
  | 'INVALID_FILE'
  | 'EMPTY_RESULT'
  | 'RECOGNITION_FAILED';

export class ScreenshotOcrError extends Error {
  constructor(
    message: string,
    readonly code: ScreenshotOcrErrorCode,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ScreenshotOcrError';
  }
}

const ACCEPTED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/bmp',
]);

const OCR_STATUS_MESSAGES: Record<string, string> = {
  'loading tesseract core': '正在加载识别引擎',
  'initializing tesseract': '正在准备识别引擎',
  'loading language traineddata': '正在加载中英文语言包',
  'initializing api': '正在初始化识别器',
  'recognizing text': '正在识别作业文字',
};

let workerPromise: ReturnType<typeof Tesseract.createWorker> | null = null;
let activeProgressReporter: ((progress: OcrProgress) => void) | undefined;

function reportMappedProgress(progress: number, message: string) {
  activeProgressReporter?.({
    progress: Math.min(0.97, Math.max(0.01, progress)),
    message,
  });
}

function mapTesseractProgress(message: Tesseract.LoggerMessage) {
  const statusKey = Object.keys(OCR_STATUS_MESSAGES).find((key) =>
    message.status.startsWith(key),
  );

  if (!statusKey) {
    return;
  }

  const languageMessage = OCR_STATUS_MESSAGES[statusKey];
  const ratio = Math.min(1, Math.max(0, message.progress || 0));

  if (statusKey === 'recognizing text') {
    reportMappedProgress(0.54 + ratio * 0.43, languageMessage);
    return;
  }

  if (statusKey === 'loading language traineddata') {
    reportMappedProgress(0.16 + ratio * 0.3, languageMessage);
    return;
  }

  if (statusKey === 'initializing api') {
    reportMappedProgress(0.46 + ratio * 0.08, languageMessage);
    return;
  }

  reportMappedProgress(0.06 + ratio * 0.1, languageMessage);
}

async function getWorker() {
  if (!workerPromise) {
    workerPromise = Tesseract.createWorker(
      'chi_sim+eng',
      Tesseract.OEM.LSTM_ONLY,
      {
        workerPath: '/tesseract/worker.min.js',
        corePath: '/tesseract',
        langPath: '/tessdata',
        logger: mapTesseractProgress,
      },
    ).catch((error: unknown) => {
      workerPromise = null;
      throw error;
    });
  }

  return workerPromise;
}

async function resetWorker() {
  const pendingWorker = workerPromise;
  workerPromise = null;

  if (!pendingWorker) {
    return;
  }

  try {
    const worker = await pendingWorker;
    await worker.terminate();
  } catch {
    // The worker may already have terminated after a recognition error.
  }
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if ('createImageBitmap' in window) {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  const image = new Image();

  try {
    image.src = objectUrl;
    await image.decode();

    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

async function prepareImage(file: File): Promise<HTMLCanvasElement> {
  if (!ACCEPTED_IMAGE_TYPES.has(file.type) || file.size === 0) {
    throw new ScreenshotOcrError(
      '请选择 PNG、JPG、WebP 或 BMP 格式的作业截图。',
      'INVALID_FILE',
    );
  }

  let decoded: DecodedImage;

  try {
    decoded = await decodeImage(file);
  } catch (error) {
    throw new ScreenshotOcrError(
      '这张图片无法打开，请重新保存截图后再试。',
      'INVALID_FILE',
      { cause: error },
    );
  }

  try {
    if (decoded.width <= 0 || decoded.height <= 0) {
      throw new ScreenshotOcrError(
        '图片尺寸无效，请选择包含作业文字的截图。',
        'INVALID_FILE',
      );
    }

    const minTargetWidth = 1_200;
    const maxTargetSide = 2_400;
    let scale = 1;

    if (decoded.width < minTargetWidth) {
      scale = Math.min(3, minTargetWidth / decoded.width);
    }

    const longestSide = Math.max(decoded.width, decoded.height) * scale;
    if (longestSide > maxTargetSide) {
      scale = Math.min(scale, maxTargetSide / Math.max(decoded.width, decoded.height));
    }

    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
      throw new ScreenshotOcrError(
        '当前浏览器无法处理截图，请尝试更换浏览器。',
        'RECOGNITION_FAILED',
      );
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(decoded.source, 0, 0, width, height);

    const imageData = context.getImageData(0, 0, width, height);
    const pixels = imageData.data;
    for (let index = 0; index < pixels.length; index += 4) {
      const grayscale =
        pixels[index] * 0.299 +
        pixels[index + 1] * 0.587 +
        pixels[index + 2] * 0.114;
      const contrasted = Math.max(
        0,
        Math.min(255, (grayscale - 128) * 1.18 + 128),
      );
      pixels[index] = contrasted;
      pixels[index + 1] = contrasted;
      pixels[index + 2] = contrasted;
    }
    context.putImageData(imageData, 0, 0);

    return canvas;
  } finally {
    decoded.cleanup();
  }
}

export function getOcrErrorMessage(error: unknown): string {
  if (error instanceof ScreenshotOcrError) {
    return error.message;
  }

  return '截图识别失败，请确认图片清晰、文字完整后重试。';
}

export const screenshotOcrService: ScreenshotOcrService = {
  async recognize(file, onProgress) {
    let lastProgress = 0;

    const report = (progress: OcrProgress) => {
      lastProgress = Math.max(lastProgress, progress.progress);
      onProgress?.({ ...progress, progress: lastProgress });
    };

    report({ progress: 0.02, message: '正在读取截图' });
    activeProgressReporter = report;

    try {
      const image = await prepareImage(file);
      report({ progress: 0.1, message: '正在准备识别引擎' });
      const worker = await getWorker();

      await worker.setParameters({
        tessedit_pageseg_mode: Tesseract.PSM.AUTO,
        preserve_interword_spaces: '1',
        user_defined_dpi: '300',
      });

      report({ progress: 0.54, message: '正在识别作业文字' });
      const result = await worker.recognize(image);
      const rawText = result.data.text;
      const items = extractRecognizedTasks(rawText);
      const text = items.length
        ? items.map((item) => item.content).join('\n')
        : normalizeRecognizedHomeworkText(rawText);

      if (!text) {
        throw new ScreenshotOcrError(
          '没有识别到清晰文字，请换一张字更大、更清楚的截图。',
          'EMPTY_RESULT',
        );
      }

      report({ progress: 1, message: '识别完成' });
      return {
        text,
        subject: detectSubjectFromText(rawText) ?? detectSubjectFromText(text),
        confidence: result.data.confidence,
        items,
      };
    } catch (error) {
      if (error instanceof ScreenshotOcrError) {
        throw error;
      }

      await resetWorker();
      throw new ScreenshotOcrError(
        '截图识别失败，请确认图片清晰并重试。',
        'RECOGNITION_FAILED',
        { cause: error },
      );
    } finally {
      activeProgressReporter = undefined;
    }
  },
};

