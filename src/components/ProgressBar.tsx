import styles from './ProgressBar.module.css';

interface ProgressBarProps {
  value: number;
  label: string;
  tone?: 'default' | 'success';
}

export function ProgressBar({
  value,
  label,
  tone = 'default',
}: ProgressBarProps) {
  const safeValue = Math.min(100, Math.max(0, Math.round(value)));

  return (
    <div
      className={`${styles.track} ${tone === 'success' ? styles.success : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safeValue}
    >
      <span className={styles.fill} style={{ width: `${safeValue}%` }} />
    </div>
  );
}

