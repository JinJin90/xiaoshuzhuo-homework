import { useState, type FormEvent } from 'react';

import styles from './TaskForm.module.css';
import { getStorageErrorMessage } from '../../data/errors';
import {
  SUBJECT_LABELS,
  SUBJECT_VALUES,
  validateTaskInput,
  type Subject,
  type TaskInput,
  type TaskInputErrors,
} from '../../domain/task';
import { AlertCircleIcon, CloseIcon, PlusIcon, RotateCcwIcon } from '../../components/icons';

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
}

export function TaskForm({ onAdd }: TaskFormProps) {
  const [subject, setSubject] = useState<Subject>('chinese');
  const [content, setContent] = useState('');
  const [fieldErrors, setFieldErrors] = useState<TaskInputErrors>({});
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submitDraft = async (draft: TaskInput) => {
    setSubmitting(true);
    setSubmitError(null);

    try {
      await onAdd(draft);
      setContent('');
      setFieldErrors({});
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
          <label htmlFor="task-content" className={styles.label}>
            作业内容
          </label>
          <textarea
            id="task-content"
            className={`${styles.textarea} ${
              fieldErrors.content ? styles.inputError : ''
            }`}
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
              setFieldErrors((current) => ({ ...current, content: undefined }));
              setSubmitError(null);
            }}
            placeholder="例如：完成《静夜思》背诵"
            rows={3}
            aria-invalid={Boolean(fieldErrors.content)}
            aria-describedby={
              fieldErrors.content ? 'task-content-error' : undefined
            }
          />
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

        <button type="submit" className={styles.submitButton} disabled={submitting}>
          <PlusIcon />
          {submitting ? '正在添加…' : '添加作业'}
        </button>
      </form>
    </section>
  );
}

