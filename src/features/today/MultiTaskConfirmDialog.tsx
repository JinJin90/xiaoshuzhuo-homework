import { useEffect, useState } from 'react';

import dialogStyles from '../../components/Dialog.module.css';
import { AlertCircleIcon, CloseIcon, ScanTextIcon } from '../../components/icons';
import { getStorageErrorMessage } from '../../data/errors';
import {
  SUBJECT_LABELS,
  type Subject,
  type TaskInput,
} from '../../domain/task';
import styles from './MultiTaskConfirmDialog.module.css';

const SUBJECT_CLASS: Record<Subject, string> = {
  chinese: styles.chinese,
  math: styles.math,
  english: styles.english,
  other: styles.other,
};

interface MultiTaskConfirmDialogProps {
  items: TaskInput[];
  onConfirm: () => Promise<void>;
  onFillInstead: () => void;
}

export function MultiTaskConfirmDialog({
  items,
  onConfirm,
  onFillInstead,
}: MultiTaskConfirmDialogProps) {
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        onFillInstead();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onFillInstead, saving]);

  const handleConfirm = async () => {
    setSaving(true);
    setErrorMessage(null);

    try {
      await onConfirm();
    } catch (error) {
      setErrorMessage(getStorageErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={dialogStyles.backdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onFillInstead();
        }
      }}
    >
      <div
        className={`${dialogStyles.dialog} ${styles.dialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="multi-task-dialog-title"
      >
        <div className={dialogStyles.dialogHeader}>
          <span className={styles.icon} aria-hidden="true">
            <ScanTextIcon width="23" height="23" />
          </span>
          <button
            type="button"
            className={dialogStyles.closeButton}
            aria-label="关闭并先填入内容"
            onClick={onFillInstead}
            disabled={saving}
          >
            <CloseIcon />
          </button>
        </div>

        <p className={styles.kicker}>截图识别结果</p>
        <h2 id="multi-task-dialog-title" className={dialogStyles.title}>
          识别到 {items.length} 条作业
        </h2>
        <p className={dialogStyles.description}>
          确认后会一次添加到今天的作业清单。若拆分的文字有误，也可以先填入输入框再调整。
        </p>

        <ul className={styles.previewList}>
          {items.map((item, index) => (
            <li key={`${item.subject}-${item.content}-${index}`}>
              <span
                className={`${styles.subject} ${SUBJECT_CLASS[item.subject]}`}
              >
                {SUBJECT_LABELS[item.subject]}
              </span>
              <span className={styles.content}>{item.content}</span>
            </li>
          ))}
        </ul>

        {errorMessage ? (
          <div className={styles.error} role="alert">
            <AlertCircleIcon width="18" height="18" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className={dialogStyles.footer}>
          <button
            type="button"
            className={dialogStyles.secondaryButton}
            onClick={onFillInstead}
            disabled={saving}
          >
            先填入内容
          </button>
          <button
            type="button"
            className={dialogStyles.primaryButton}
            onClick={() => void handleConfirm()}
            disabled={saving}
          >
            {saving ? '正在添加…' : `添加 ${items.length} 条作业`}
          </button>
        </div>
      </div>
    </div>
  );
}

