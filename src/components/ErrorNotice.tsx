import styles from './ErrorNotice.module.css';
import { AlertCircleIcon, CloseIcon, RotateCcwIcon } from './icons';

interface ErrorNoticeProps {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  busy?: boolean;
}

export function ErrorNotice({
  message,
  onRetry,
  onDismiss,
  busy = false,
}: ErrorNoticeProps) {
  return (
    <div className={styles.notice} role="alert" aria-live="assertive">
      <span className={styles.icon} aria-hidden="true">
        <AlertCircleIcon />
      </span>
      <p className={styles.message}>{message}</p>
      <div className={styles.actions}>
        {onRetry ? (
          <button
            type="button"
            className={styles.retry}
            onClick={onRetry}
            disabled={busy}
          >
            <RotateCcwIcon width="16" height="16" />
            {busy ? '正在重试' : '重试'}
          </button>
        ) : null}
        {onDismiss ? (
          <button
            type="button"
            className={styles.dismiss}
            aria-label="关闭提示"
            onClick={onDismiss}
          >
            <CloseIcon width="18" height="18" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

