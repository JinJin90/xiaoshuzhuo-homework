import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';

import styles from './TaskForm.module.css';
import { getStorageErrorMessage } from '../../data/errors';
import { normalizeRecognizedHomeworkText } from '../../domain/ocr';
import {
  SUBJECT_LABELS,
  SUBJECT_VALUES,
  validateTaskInput,
  type Subject,
  type TaskInput,
  type TaskInputErrors,
} from '../../domain/task';
import {
  getOcrErrorMessage,
  ScreenshotOcrError,
  type ScreenshotOcrService,
} from '../../services/screenshotOcr';
import {
  AlertCircleIcon,
  CheckIcon,
  CloseIcon,
  PlusIcon,
  RotateCcwIcon,
  ScanTextIcon,
} from '../../components/icons';

const SUBJECT_BADGES: Record<Subject, string> = {
  chinese: '语',
  math: '数',
  english: '英',
  other: '其',
};

interface SubmitError {
  message: string;
  draft: TaskInput;
}

interface TaskFormProps {
  onAdd: (draft: TaskInput) => Promise<void>;
  ocrService: ScreenshotOcrService;
}

type OcrUiState =
  | { phase: 'idle' }
  | {
      phase: 'working';
      progress: number;
      message: string;
      fileName: string;
    }
  | { phase: 'done'; message: string }
  | { phase: 'error'; message: string; file: File };

const ACCEPTED_IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/bmp';

export function TaskForm({ onAdd, ocrService }: TaskFormProps) {
  const [subject, setSubject] = useState<Subject>('chinese');
  const [content, setContent] = useState('');
  const [fieldErrors, setFieldErrors] = useState<TaskInputErrors>({});
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ocrState, setOcrState] = useState<OcrUiState>({ phase: 'idle' });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ocrRunId = useRef(0);
  const contentRef = useRef('');
  const recognizing = ocrState.phase === 'working';

  useEffect(
    () => () => {
      ocrRunId.current += 1;
    },
    [],
  );

  const recognizeFile = async (file: File) => {
    const runId = ++ocrRunId.current;
    setOcrState({
      phase: 'working',
      progress: 0.02,
      message: '正在读取截图',
      fileName: file.name,
    });

    try {
      const result = await ocrService.recognize(file, (progress) => {
        if (ocrRunId.current !== runId) {
          return;
        }

        setOcrState({
          phase: 'working',
          progress: progress.progress,
          message: progress.message,
          fileName: file.name,
        });
      });

      if (ocrRunId.current !== runId) {
        return;
      }

      const normalizedText = normalizeRecognizedHomeworkText(result.text);
      if (!normalizedText) {
        throw new ScreenshotOcrError(
          '没有识别到清晰文字，请换一张字更大、更清楚的截图。',
          'EMPTY_RESULT',
        );
      }

      const existingContent = contentRef.current.trimEnd();
      const hadContent = existingContent.length > 0;
      const nextContent = hadContent
        ? `${existingContent}\n${normalizedText}`
        : normalizedText;
      contentRef.current = nextContent;
      setContent(nextContent);
      setFieldErrors((current) => ({
        ...current,
        content: undefined,
        ...(!hadContent && result.subject ? { subject: undefined } : {}),
      }));
      setSubmitError(null);

      const subjectChanged = !hadContent && Boolean(result.subject);
      if (subjectChanged && result.subject) {
        setSubject(result.subject);
      }

      setOcrState({
        phase: 'done',
        message: `${
          hadContent ? '识别结果已追加到作业内容' : '截图内容已填入作业内容'
        }${
          subjectChanged && result.subject
            ? `，科目已切换为${SUBJECT_LABELS[result.subject]}`
            : ''
        }`,
      });
    } catch (error) {
      if (ocrRunId.current !== runId) {
        return;
      }

      setOcrState({
        phase: 'error',
        message: getOcrErrorMessage(error),
        file,
      });
    }
  };

  const handleOcrFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';

    if (file) {
      void recognizeFile(file);
    }
  };

  const submitDraft = async (draft: TaskInput) => {
    setSubmitting(true);
    setSubmitError(null);

    try {
      await onAdd(draft);
      contentRef.current = '';
      setContent('');
      setFieldErrors({});
      setOcrState({ phase: 'idle' });
    } catch (error) {
      setSubmitError({
        message: getStorageErrorMessage(error),
        draft,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateTaskInput({ subject, content });

    if (!validation.ok) {
      setSubmitError(null);
      setFieldErrors(validation.errors);
      return;
    }

    await submitDraft(validation.data);
  };

  return (
    <section className={styles.card} aria-labelledby="task-form-title">
      <div className={styles.header}>
        <div>
          <p className={styles.kicker}>家长填写</p>
          <h2 id="task-form-title" className={styles.title}>
            添加今天的作业
          </h2>
        </div>
        <span className={styles.speedHint}>一分钟内轻松完成</span>
      </div>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <fieldset className={styles.fieldset}>
          <legend className={styles.label}>选择科目</legend>
          <div className={styles.subjectGrid}>
            {SUBJECT_VALUES.map((value) => {
              const selected = subject === value;

              return (
                <label
                  key={value}
                  className={`${styles.subjectOption} ${
                    selected ? styles.selected : ''
                  } ${styles[value]}`}
                >
                  <input
                    type="radio"
                    name="subject"
                    value={value}
                    checked={selected}
                    onChange={() => {
                      setSubject(value);
                      setFieldErrors((current) => ({
                        ...current,
                        subject: undefined,
                      }));
                      setSubmitError(null);
                      if (ocrState.phase === 'done') {
                        setOcrState({ phase: 'idle' });
                      }
                    }}
                    className="sr-only"
                  />
                  <span className={styles.subjectBadge} aria-hidden="true">
                    {SUBJECT_BADGES[value]}
                  </span>
                  <span>{SUBJECT_LABELS[value]}</span>
                </label>
              );
            })}
          </div>
          {fieldErrors.subject ? (
            <p className={styles.fieldError} role="alert">
              {fieldErrors.subject}
            </p>
          ) : null}
        </fieldset>

        <div className={styles.field}>
          <div className={styles.fieldHeader}>
            <label htmlFor="task-content" className={styles.label}>
              作业内容
            </label>
            <button
              type="button"
              className={styles.ocrButton}
              onClick={() => fileInputRef.current?.click()}
              disabled={submitting || recognizing}
            >
              <ScanTextIcon width="17" height="17" />
              {recognizing ? '识别中…' : '截图识别'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_IMAGE_TYPES}
              className="sr-only"
              aria-label="选择作业截图"
              tabIndex={-1}
              onChange={handleOcrFileChange}
              disabled={submitting || recognizing}
            />
          </div>
          <p id="task-content-ocr-hint" className={styles.ocrHint}>
            支持 PNG、JPG、WebP、BMP，截图仅在本机识别，不会上传。
          </p>
          <textarea
            id="task-content"
            className={`${styles.textarea} ${
              fieldErrors.content ? styles.inputError : ''
            }`}
            value={content}
            onChange={(event) => {
              contentRef.current = event.target.value;
              setContent(event.target.value);
              setFieldErrors((current) => ({ ...current, content: undefined }));
              setSubmitError(null);
              if (ocrState.phase !== 'working') {
                setOcrState({ phase: 'idle' });
              }
            }}
            placeholder="例如：完成《静夜思》背诵"
            rows={3}
            aria-invalid={Boolean(fieldErrors.content)}
            aria-describedby={
              [
                'task-content-ocr-hint',
                fieldErrors.content ? 'task-content-error' : null,
              ]
                .filter(Boolean)
                .join(' ')
            }
          />
          {ocrState.phase === 'working' ? (
            <div className={styles.ocrProgress} role="status" aria-live="polite">
              <div className={styles.ocrProgressTop}>
                <span className={styles.ocrSpinner} aria-hidden="true" />
                <span>{ocrState.message}</span>
                <strong>{Math.round(ocrState.progress * 100)}%</strong>
              </div>
              <div
                className={styles.ocrProgressTrack}
                role="progressbar"
                aria-label="截图文字识别进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(ocrState.progress * 100)}
              >
                <span
                  style={{
                    width: `${Math.min(100, Math.max(0, ocrState.progress * 100))}%`,
                  }}
                />
              </div>
              <p className={styles.ocrFileName}>{ocrState.fileName}</p>
            </div>
          ) : null}
          {ocrState.phase === 'done' ? (
            <div className={styles.ocrSuccess} role="status" aria-live="polite">
              <CheckIcon width="17" height="17" />
              <span>{ocrState.message}</span>
            </div>
          ) : null}
          {ocrState.phase === 'error' ? (
            <div className={styles.ocrError} role="alert">
              <AlertCircleIcon width="18" height="18" />
              <div className={styles.ocrErrorText}>
                <p>{ocrState.message}</p>
                <span>{ocrState.file.name}</span>
              </div>
              <div className={styles.ocrErrorActions}>
                <button
                  type="button"
                  className={styles.retryButton}
                  onClick={() => void recognizeFile(ocrState.file)}
                >
                  <RotateCcwIcon width="15" height="15" />
                  重试
                </button>
                <button
                  type="button"
                  className={styles.dismissButton}
                  aria-label="关闭截图识别错误"
                  onClick={() => setOcrState({ phase: 'idle' })}
                >
                  <CloseIcon width="16" height="16" />
                </button>
              </div>
            </div>
          ) : null}
          {fieldErrors.content ? (
            <p id="task-content-error" className={styles.fieldError} role="alert">
              {fieldErrors.content}
            </p>
          ) : null}
        </div>

        {submitError ? (
          <div className={styles.submitError} role="alert">
            <AlertCircleIcon width="18" height="18" />
            <p>{submitError.message}</p>
            <div className={styles.errorActions}>
              <button
                type="button"
                className={styles.retryButton}
                onClick={() => void submitDraft(submitError.draft)}
                disabled={submitting}
              >
                <RotateCcwIcon width="15" height="15" />
                {submitting ? '正在重试' : '重试'}
              </button>
              <button
                type="button"
                className={styles.dismissButton}
                aria-label="关闭作业保存错误"
                onClick={() => setSubmitError(null)}
              >
                <CloseIcon width="16" height="16" />
              </button>
            </div>
          </div>
        ) : null}

        <button
          type="submit"
          className={styles.submitButton}
          disabled={submitting || recognizing}
        >
          <PlusIcon />
          {submitting ? '正在添加…' : '添加作业'}
        </button>
      </form>
    </section>
  );
}

