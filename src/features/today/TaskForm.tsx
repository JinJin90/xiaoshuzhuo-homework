import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';

import styles from './TaskForm.module.css';
import { MultiTaskConfirmDialog } from './MultiTaskConfirmDialog';
import { getStorageErrorMessage } from '../../data/errors';
import {
  extractRecognizedTasks,
  toRecognizedTaskInputs,
} from '../../domain/ocr';
import {
  PRIORITY_LABELS,
  PRIORITY_VALUES,
  SUBJECT_LABELS,
  SUBJECT_VALUES,
  validateTaskInput,
  type Priority,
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
  ChevronLeftIcon,
  ChevronRightIcon,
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
  drafts: TaskInput[];
}

interface TaskFormProps {
  onAddMany: (drafts: TaskInput[]) => Promise<void>;
  ocrService: ScreenshotOcrService;
  expanded: boolean;
  onToggleExpanded: () => void;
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

interface MultiTaskCandidate {
  items: TaskInput[];
  fillText: string;
}

export function TaskForm({
  onAddMany,
  ocrService,
  expanded,
  onToggleExpanded,
}: TaskFormProps) {
  const [subject, setSubject] = useState<Subject>('chinese');
  const [priority, setPriority] = useState<Priority>('medium');
  const [content, setContent] = useState('');
  const [fieldErrors, setFieldErrors] = useState<TaskInputErrors>({});
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ocrState, setOcrState] = useState<OcrUiState>({ phase: 'idle' });
  const [multiTaskCandidate, setMultiTaskCandidate] =
    useState<MultiTaskCandidate | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ocrRunId = useRef(0);
  const contentRef = useRef('');
  const priorityRef = useRef<Priority>('medium');
  const recognizing = ocrState.phase === 'working';

  useEffect(
    () => () => {
      ocrRunId.current += 1;
    },
    [],
  );

  const appendRecognizedText = (text: string): boolean => {
    const existingContent = contentRef.current.trimEnd();
    const hadContent = existingContent.length > 0;
    const nextContent = hadContent ? `${existingContent}\n${text}` : text;
    contentRef.current = nextContent;
    setContent(nextContent);
    return hadContent;
  };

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

      const recognizedItems = result.items?.length
        ? result.items
        : extractRecognizedTasks(result.text, result.subject);
      const fallbackSubject = result.subject ?? subject;
      const recognizedDrafts = toRecognizedTaskInputs(
        recognizedItems,
        fallbackSubject,
        priorityRef.current,
      );

      if (recognizedDrafts.length === 0 && result.text.trim()) {
        recognizedDrafts.push({
          subject: fallbackSubject,
          content: result.text.trim(),
          priority: priorityRef.current,
        });
      }

      if (recognizedDrafts.length === 0) {
        throw new ScreenshotOcrError(
          '没有识别到清晰文字，请换一张字更大、更清楚的截图。',
          'EMPTY_RESULT',
        );
      }

      if (recognizedDrafts.length > 1) {
        setMultiTaskCandidate({
          items: recognizedDrafts,
          fillText: recognizedDrafts
            .map(
              (draft) => `${SUBJECT_LABELS[draft.subject]}：${draft.content}`,
            )
            .join('\n'),
        });
        setOcrState({
          phase: 'done',
          message: `识别到 ${recognizedDrafts.length} 条作业，请确认`,
        });
        return;
      }

      const recognizedDraft = recognizedDrafts[0];
      const hadContent = appendRecognizedText(recognizedDraft.content);
      setFieldErrors((current) => ({
        ...current,
        content: undefined,
        ...(!hadContent ? { subject: undefined } : {}),
      }));
      setSubmitError(null);

      if (!hadContent) {
        setSubject(recognizedDraft.subject);
      }

      const subjectChanged =
        !hadContent && recognizedDraft.subject !== subject;

      setOcrState({
        phase: 'done',
        message: `${
          hadContent ? '识别结果已追加到作业内容' : '截图内容已填入作业内容'
        }${
          subjectChanged
            ? `，科目已切换为${SUBJECT_LABELS[recognizedDraft.subject]}`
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

  const submitDrafts = async (drafts: TaskInput[]) => {
    setSubmitting(true);
    setSubmitError(null);

    try {
      await onAddMany(drafts);
      contentRef.current = '';
      setContent('');
      setFieldErrors({});
      setOcrState({ phase: 'idle' });
      setMultiTaskCandidate(null);
    } catch (error) {
      setSubmitError({
        message: getStorageErrorMessage(error),
        drafts,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateTaskInput({ subject, content, priority });

    if (!validation.ok) {
      setSubmitError(null);
      setFieldErrors(validation.errors);
      return;
    }

    await submitDrafts([validation.data]);
  };

  const handleConfirmMultiTasks = async () => {
    if (!multiTaskCandidate) {
      return;
    }

    const itemCount = multiTaskCandidate.items.length;
    const hadExistingContent = contentRef.current.trim().length > 0;
    await onAddMany(multiTaskCandidate.items);

    if (!hadExistingContent) {
      contentRef.current = '';
      setContent('');
      setFieldErrors({});
    }

    setMultiTaskCandidate(null);
    setSubmitError(null);
    setOcrState({
      phase: 'done',
      message: `已添加 ${itemCount} 条作业${
        hadExistingContent ? '，原有输入已保留' : ''
      }`,
    });
  };

  const handleFillMultiTasksInstead = () => {
    if (!multiTaskCandidate) {
      return;
    }

    const candidate = multiTaskCandidate;
    const hadContent = appendRecognizedText(candidate.fillText);
    const uniqueSubjects = new Set(
      candidate.items.map((item) => item.subject),
    );

    if (!hadContent && uniqueSubjects.size === 1) {
      setSubject(candidate.items[0].subject);
    }

    setFieldErrors((current) => ({ ...current, content: undefined }));
    setSubmitError(null);
    setMultiTaskCandidate(null);
    setOcrState({
      phase: 'done',
      message: `已将 ${candidate.items.length} 条内容填入输入框，请手动调整`,
    });
  };

  if (!expanded) {
    return (
      <section
        className={`${styles.card} ${styles.collapsedRail}`}
        aria-label="添加作业已收起"
      >
        <button
          type="button"
          className={styles.expandRailButton}
          aria-label="展开"
          aria-expanded="false"
          aria-controls="task-form-panel"
          onClick={onToggleExpanded}
        >
          <span className={styles.railIcon} aria-hidden="true">
            <PlusIcon width="20" height="20" />
          </span>
          <span className={styles.railLabel}>添加作业</span>
          <span className={styles.railArrow} aria-hidden="true">
            <ChevronRightIcon width="18" height="18" />
          </span>
        </button>
      </section>
    );
  }

  return (
    <section className={styles.card} aria-labelledby="task-form-title">
      <div className={styles.header}>
        <div>
          <p className={styles.kicker}>家长填写</p>
          <h2 id="task-form-title" className={styles.title}>
            添加今天的作业
          </h2>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.collapseButton}
            aria-expanded="true"
            aria-controls="task-form-panel"
            onClick={onToggleExpanded}
            disabled={submitting || recognizing}
          >
            <ChevronLeftIcon width="16" height="16" />
            收起
          </button>
        </div>
      </div>

      <form
        id="task-form-panel"
        className={styles.form}
        onSubmit={handleSubmit}
        noValidate
      >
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

        <fieldset className={styles.fieldset}>
          <legend className={styles.label}>优先级</legend>
          <div className={styles.priorityGrid}>
            {PRIORITY_VALUES.map((value) => {
              const selected = priority === value;

              return (
                <label
                  key={value}
                  className={`${styles.priorityOption} ${
                    selected ? styles.prioritySelected : ''
                  } ${styles[value]}`}
                >
                  <input
                    type="radio"
                    name="priority"
                    value={value}
                    checked={selected}
                    onChange={() => {
                      priorityRef.current = value;
                      setPriority(value);
                      setFieldErrors((current) => ({
                        ...current,
                        priority: undefined,
                      }));
                      setSubmitError(null);
                    }}
                    className="sr-only"
                  />
                  <span className={styles.priorityDot} aria-hidden="true" />
                  <span>{PRIORITY_LABELS[value]}</span>
                </label>
              );
            })}
          </div>
          {fieldErrors.priority ? (
            <p className={styles.fieldError} role="alert">
              {fieldErrors.priority}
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
                onClick={() => void submitDrafts(submitError.drafts)}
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

      {multiTaskCandidate ? (
        <MultiTaskConfirmDialog
          items={multiTaskCandidate.items}
          onConfirm={handleConfirmMultiTasks}
          onFillInstead={handleFillMultiTasksInstead}
        />
      ) : null}
    </section>
  );
}

