import styles from './App.module.css';
import { useTodayKey } from './hooks/useTodayKey';
import { BookOpenIcon, ShieldIcon } from '../components/icons';
import { taskRepository } from '../data/client';
import type { TaskRepository } from '../data/taskRepository';
import { systemDateService, type DateService } from '../domain/date';
import { TodayPage } from '../features/today/TodayPage';

interface AppProps {
  repository?: TaskRepository;
  dateService?: DateService;
}

export default function App({
  repository = taskRepository,
  dateService = systemDateService,
}: AppProps) {
  const todayKey = useTodayKey(dateService);

  return (
    <div className={styles.app}>
      <div className={styles.ambientOne} aria-hidden="true" />
      <div className={styles.ambientTwo} aria-hidden="true" />

      <header className={styles.header}>
        <a className={styles.brand} href="#/" aria-label="小书桌首页">
          <span className={styles.brandMark} aria-hidden="true">
            <BookOpenIcon width="23" height="23" />
          </span>
          <span className={styles.brandText}>
            <strong>小书桌</strong>
            <span>作业打卡</span>
          </span>
        </a>

        <div className={styles.localBadge}>
          <ShieldIcon width="16" height="16" />
          <span>数据仅保存在当前浏览器</span>
        </div>
      </header>

      <main className={styles.main}>
        <TodayPage key={todayKey} repository={repository} dateKey={todayKey} />
      </main>

      <footer className={styles.footer}>
        <p>
          作业与打卡记录只保存在这台设备的当前浏览器中。清除站点数据或更换设备后，记录不会自动恢复。
        </p>
      </footer>
    </div>
  );
}


