import { useEffect, useState, type FormEvent } from 'react';

import dialogStyles from '../../components/Dialog.module.css';
import {
  AlertCircleIcon,
  CloseIcon,
  RotateCcwIcon,
} from '../../components/icons';
import { getStorageErrorMessage } from '../../data/errors';
import {
  PRIORITY_LABELS,
  PRIORITY_VALUES,
  SUBJECT_LABELS,
  SUBJECT_VALUES,
  validateTaskInput,
  type Priority,
  type Subject,
  type Task,
  type TaskInput,
  type TaskInputErrors,
} from '../../domain/task';
import formStyles from './TaskForm.module.css';
import styles from './TaskEditorDialog.module.css';

interface TaskEditorDialogProps {
  task: Task;
  onCancel: () => void;
  onSave: (draft: TaskInput) => Promise<void>;
}

export function TaskEditorDialog({
  task,
  onCancel,
  onSave,
}: TaskEditorDialogProps) {
  const [subject, setSubject] = useState<Subject>(task.subject);
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [content, setContent] = useState(task.content);
  const [fieldErrors, setFieldErrors] = useState<TaskInputErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{
    message: string;
    draft: TaskInput;
  } | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  const saveDraft = async (draft: TaskInput) => {
    setSaving(true);
    setSaveError(null);

    try {
      await onSave(draft);
    } catch (error) {
      setSaveError({ message: getStorageErrorMessage(error), draft });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateTaskInput({ subject, content, priority });

    if (!validation.ok) {
      setSaveError(null);
      setFieldErrors(validation.errors);
      return;
    }

    await saveDraft(validation.data);
  };

  return (
    <div
      className={dialogStyles.backdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onCancel();
        }
      }}
    >
      <div
        className={dialogStyles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-task-title"
      >
        <div className={dialogStyles.dialogHeader}>
          <div>
            <p className={styles.kicker}>调整作业</p>
            <h2 id="edit-task-title" className={dialogStyles.title}>
              修改作业
            </h2>
          </div>
          <button
            type="button"
            className={dialogStyles.closeButton}
            aria-label="关闭修改窗口"
            onClick={onCancel}
            disabled={saving}
          >
            <CloseIcon />
          </button>
        </div>

        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <fieldset className={styles.fieldset}>
            <legend className={formStyles.label}>科目</legend>
            <div className={formStyles.subjectGrid}>
              {SUBJECT_VALUES.map((value) => {
                const selected = subject === value;

                return (
                  <label
                    key={value}
                    className={`${formStyles.subjectOption} ${
                      selected ? formStyles.selected : ''
                    } ${formStyles[value]}`}
                  >
                    <input
                      type="radio"
                      name="edit-subject"
                      value={value}
                      checked={selected}
                      onChange={() => {
                        setSubject(value);
                        setFieldErrors((current) => ({
                          ...current,
                          subject: undefined,
                        }));
                        setSaveError(null);
                      }}
                      className="sr-only"
                    />
                    <span>{SUBJECT_LABELS[value]}</span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.subject ? (
              <p className={formStyles.fieldError} role="alert">
                {fieldErrors.subject}
              </p>
            ) : null}
          </fieldset>

          <fieldset className={styles.fieldset}>
            <legend className={formStyles.label}>优先级</legend>
            <div className={formStyles.priorityGrid}>
              {PRIORITY_VALUES.map((value) => {
                const selected = priority === value;

                return (
                  <label
                    key={value}
                    className={`${formStyles.priorityOption} ${
                      selected ? formStyles.prioritySelected : ''
                    } ${formStyles[value]}`}
                  >
                    <input
                      type="radio"
                      name="edit-priority"
                      value={value}
                      checked={selected}
                      onChange={() => {
                        setPriority(value);
                        setFieldErrors((current) => ({
                          ...current,
                          priority: undefined,
                        }));
                        setSaveError(null);
                      }}
                      className="sr-only"
                    />
                    <span className={formStyles.priorityDot} aria-hidden="true" />
                    <span>{PRIORITY_LABELS[value]}</span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.priority ? (
              <p className={formStyles.fieldError} role="alert">
                {fieldErrors.priority}
              </p>
            ) : null}
          </fieldset>

          <div>
            <label htmlFor="edit-task-content" className={formStyles.label}>
              作业内容
            </label>
            <textarea
              id="edit-task-content"
              className={`${formStyles.textarea} ${
                fieldErrors.content ? formStyles.inputError : ''
              }`}
              value={content}
              onChange={(event) => {
                setContent(event.target.value);
                setFieldErrors((current) => ({
                  ...current,
                  content: undefined,
                }));
                setSaveError(null);
              }}
              rows={3}
              autoFocus
              aria-invalid={Boolean(fieldErrors.content)}
            />
            {fieldErrors.content ? (
              <p className={formStyles.fieldError} role="alert">
                {fieldErrors.content}
              </p>
            ) : null}
          </div>

          {saveError ? (
            <div className={styles.saveError} role="alert">
              <AlertCircleIcon width="18" height="18" />
              <p>{saveError.message}</p>
              <button
                type="button"
                className={styles.retry}
                onClick={() => void saveDraft(saveError.draft)}
                disabled={saving}
              >
                <RotateCcwIcon width="15" height="15" />
                重试
              </button>
            </div>
          ) : null}

          <div className={dialogStyles.footer}>
            <button
              type="button"
              className={dialogStyles.secondaryButton}
              onClick={onCancel}
              disabled={saving}
            >
              取消
            </button>
            <button
              type="submit"
              className={dialogStyles.primaryButton}
              disabled={saving}
            >
              {saving ? '正在保存…' : '保存修改'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

