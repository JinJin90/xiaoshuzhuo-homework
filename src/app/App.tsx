import styles from './App.module.css';
import { useTodayKey } from './hooks/useTodayKey';
import { useHashRoute } from './useHashRoute';
import { BookOpenIcon, HistoryIcon, HomeIcon, ShieldIcon } from '../components/icons';
import { taskRepository } from '../data/client';
import type { TaskRepository } from '../data/taskRepository';
import { systemDateService, type DateService } from '../domain/date';
import { HistoryPage } from '../features/history/HistoryPage';
import { TodayPage } from '../features/today/TodayPage';
import {
  screenshotOcrService,
  type ScreenshotOcrService,
} from '../services/screenshotOcr';

interface AppProps {
  repository?: TaskRepository;
  dateService?: DateService;
  ocrService?: ScreenshotOcrService;
}

export default function App({
  repository = taskRepository,
  dateService = systemDateService,
  ocrService = screenshotOcrService,
}: AppProps) {
  const todayKey = useTodayKey(dateService);
  const route = useHashRoute();
  const isToday = route.page === 'today';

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
        {isToday ? (
          <TodayPage
            key={todayKey}
            repository={repository}
            dateKey={todayKey}
            ocrService={ocrService}
          />
        ) : (
          <HistoryPage
            repository={repository}
            dateKey={route.dateKey}
            todayKey={todayKey}
          />
        )}
      </main>

      <footer className={styles.footer}>
        <p>
          作业与打卡记录只保存在这台设备的当前浏览器中。清除站点数据或更换设备后，记录不会自动恢复。
        </p>
      </footer>

      <nav className={styles.bottomNav} aria-label="主要导航">
        <a
          className={`${styles.navLink} ${isToday ? styles.navLinkActive : ''}`}
          href="#/"
          aria-current={isToday ? 'page' : undefined}
        >
          <HomeIcon width="19" height="19" />
          今日作业
        </a>
        <a
          className={`${styles.navLink} ${
            route.page === 'history' ? styles.navLinkActive : ''
          }`}
          href="#/history"
          aria-current={route.page === 'history' ? 'page' : undefined}
        >
          <HistoryIcon width="19" height="19" />
          历史记录
        </a>
      </nav>
    </div>
  );
}


