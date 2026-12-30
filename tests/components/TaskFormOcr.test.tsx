import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import App from '../../src/app/App';
import {
  ScreenshotOcrError,
  type ScreenshotOcrResult,
  type ScreenshotOcrService,
} from '../../src/services/screenshotOcr';
import { createFixedDateService } from '../helpers/fixedDateService';
import { cleanupTestDatabases, createTestRepository } from '../helpers/testDatabase';

const fixedDate = new Date(2026, 11, 29, 18, 30, 0);
const fixedDateService = createFixedDateService(fixedDate);
const screenshotFile = new File(['fake image'], 'homework.png', {
  type: 'image/png',
});

afterEach(async () => {
  await cleanupTestDatabases();
});

function createOcrService(
  recognize: ScreenshotOcrService['recognize'],
): ScreenshotOcrService {
  return { recognize };
}

async function renderPage(ocrService: ScreenshotOcrService) {
  const { repository } = createTestRepository();
  render(
    <App
      repository={repository}
      dateService={fixedDateService}
      ocrService={ocrService}
    />,
  );
  await screen.findByTestId('progress-count');
}

describe('作业内容截图识别', () => {
  it('识别成功后填入可编辑内容并自动选择科目', async () => {
    const user = userEvent.setup();
    const recognize = vi.fn<ScreenshotOcrService['recognize']>(
      async (_file, onProgress) => {
        onProgress?.({ progress: 0.45, message: '正在识别作业文字' });
        return {
          text: '数学\n完 成 口 算 练 习',
          subject: 'math',
          confidence: 92,
        };
      },
    );
    await renderPage(createOcrService(recognize));

    expect(screen.getByLabelText('选择作业截图')).toHaveAttribute(
      'accept',
      'image/png,image/jpeg,image/webp,image/bmp',
    );
    await user.upload(screen.getByLabelText('选择作业截图'), screenshotFile);

    await waitFor(() => {
      expect(screen.getByLabelText('作业内容')).toHaveValue('完成口算练习');
    });
    expect(screen.getByRole('radio', { name: '数学' })).toBeChecked();
    expect(
      screen.getByText('截图内容已填入作业内容，科目已切换为数学'),
    ).toBeInTheDocument();
    expect(recognize).toHaveBeenCalledWith(screenshotFile, expect.any(Function));

    await user.click(screen.getByRole('button', { name: '添加作业' }));
    expect(
      await screen.findByRole('button', { name: '完成打卡：完成口算练习' }),
    ).toBeInTheDocument();
    expect(
      screen
        .getByRole('button', { name: '完成打卡：完成口算练习' })
        .closest('li'),
    ).toHaveTextContent('数学');
  });

  it('已有内容时追加识别结果，避免覆盖家长输入', async () => {
    const user = userEvent.setup();
    const recognize = vi.fn<ScreenshotOcrService['recognize']>(async () => ({
      text: '完成口算练习',
      subject: 'math',
      confidence: 90,
    }));
    await renderPage(createOcrService(recognize));

    await user.type(screen.getByLabelText('作业内容'), '先读课文');
    await user.upload(screen.getByLabelText('选择作业截图'), screenshotFile);

    await waitFor(() => {
      expect(screen.getByLabelText('作业内容')).toHaveValue(
        '先读课文\n完成口算练习',
      );
    });
    expect(screen.getByRole('radio', { name: '语文' })).toBeChecked();
    expect(screen.getByText('识别结果已追加到作业内容')).toBeInTheDocument();
  });

  it('识别期间显示进度并禁用重复提交', async () => {
    const user = userEvent.setup();
    let finishRecognition: ((result: ScreenshotOcrResult) => void) | undefined;
    const recognize = vi.fn<ScreenshotOcrService['recognize']>((_file, onProgress) => {
      onProgress?.({ progress: 0.4, message: '正在识别作业文字' });
      return new Promise<ScreenshotOcrResult>((resolve) => {
        finishRecognition = resolve;
      });
    });
    await renderPage(createOcrService(recognize));

    await user.upload(screen.getByLabelText('选择作业截图'), screenshotFile);

    expect(
      await screen.findByRole('progressbar', { name: '截图文字识别进度' }),
    ).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByRole('button', { name: '添加作业' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '识别中…' })).toBeDisabled();

    await act(async () => {
      finishRecognition?.({
        text: '完成口算练习',
        subject: 'math',
        confidence: 94,
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText('作业内容')).toHaveValue('完成口算练习');
    });
    expect(screen.getByRole('button', { name: '添加作业' })).toBeEnabled();
  });

  it('识别失败时显示错误并允许对同一张截图重试', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    const recognize = vi.fn<ScreenshotOcrService['recognize']>(async () => {
      attempts += 1;

      if (attempts === 1) {
        throw new ScreenshotOcrError(
          '截图识别失败，请确认图片清晰并重试。',
          'RECOGNITION_FAILED',
        );
      }

      return {
        text: '朗读英语单词',
        subject: 'english',
        confidence: 88,
      };
    });
    await renderPage(createOcrService(recognize));

    await user.upload(screen.getByLabelText('选择作业截图'), screenshotFile);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '截图识别失败，请确认图片清晰并重试。',
    );
    expect(screen.getByLabelText('作业内容')).toHaveValue('');

    await user.click(screen.getByRole('button', { name: '重试' }));

    await waitFor(() => {
      expect(screen.getByLabelText('作业内容')).toHaveValue('朗读英语单词');
    });
    expect(screen.getByRole('radio', { name: '英语' })).toBeChecked();
    expect(recognize).toHaveBeenCalledTimes(2);
  });

  it('识别到多条作业时弹出确认框，确认后一次批量添加', async () => {
    const user = userEvent.setup();
    const recognize = vi.fn<ScreenshotOcrService['recognize']>(async () => ({
      text: '数学\n1. 完成口算练习\n2. 订正错题',
      subject: 'math',
      confidence: 93,
    }));
    await renderPage(createOcrService(recognize));

    await user.upload(screen.getByLabelText('选择作业截图'), screenshotFile);

    const dialog = await screen.findByRole('dialog', { name: '识别到 2 条作业' });
    expect(within(dialog).getByText('完成口算练习')).toBeInTheDocument();
    expect(within(dialog).getByText('订正错题')).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: '添加 2 条作业' }),
    );

    expect(
      await screen.findByRole('button', { name: '完成打卡：完成口算练习' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '完成打卡：订正错题' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('progress-count')).toHaveTextContent('0 / 2 项');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('作业内容')).toHaveValue('');
  });

  it('多任务确认框选择先填入内容时保留输入并可手动调整', async () => {
    const user = userEvent.setup();
    const recognize = vi.fn<ScreenshotOcrService['recognize']>(async () => ({
      text: '数学\n1. 完成口算练习\n2. 订正错题',
      subject: 'math',
      confidence: 91,
    }));
    await renderPage(createOcrService(recognize));

    await user.upload(screen.getByLabelText('选择作业截图'), screenshotFile);
    const dialog = await screen.findByRole('dialog', { name: '识别到 2 条作业' });
    await user.click(within(dialog).getByRole('button', { name: '先填入内容' }));

    await waitFor(() => {
      expect(screen.getByLabelText('作业内容')).toHaveValue(
        '数学：完成口算练习\n数学：订正错题',
      );
    });
    expect(screen.getByTestId('progress-count')).toHaveTextContent('0 / 0 项');
    expect(screen.getByRole('radio', { name: '数学' })).toBeChecked();
  });
});

