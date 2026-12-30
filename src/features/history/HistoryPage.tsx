import { useCallback } from 'react';

import styles from './HistoryPage.module.css';
import { ProgressBar } from '../../components/ProgressBar';
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  HistoryIcon,
  HomeIcon,
  RotateCcwIcon,
} from '../../components/icons';
import { getReadErrorMessage } from '../../data/errors';
import type { TaskRepository } from '../../data/taskRepository';
import { useLiveTaskQuery } from '../../data/useLiveTaskQuery';
import {
  formatCompletedTime,
  formatDateHeading,
  formatHistoryDate,
  formatHistoryDateFull,
} from '../../domain/date';
import {
  PRIORITY_LABELS,
  SUBJECT_LABELS,
  getTaskProgress,
  type DaySummary,
  type Priority,
  type Subject,
  type Task,
} from '../../domain/task';

const SUBJECT_CLASS: Record<Subject, string> = {
  chinese: styles.chinese,
  math: styles.math,
  english: styles.english,
  other: styles.other,
};

const PRIORITY_CLASS: Record<Priority, string> = {
  high: styles.priorityHigh,
  medium: styles.priorityMedium,
  low: styles.priorityLow,
};

interface HistoryPageProps {
  repository: TaskRepository;
  dateKey: string | null;
  todayKey: string;
}

function LoadingState() {
  return (
    <section className={styles.statePanel} role="status" aria-busy="true">
      <span className={styles.stateIcon} aria-hidden="true">
        <HistoryIcon width="30" height="30" />
      </span>
      <p>正在翻阅历史记录…</p>
    </section>
  );
}

function ReadErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <section className={styles.statePanel} role="alert">
      <span className={`${styles.stateIcon} ${styles.errorIcon}`} aria-hidden="true">
        <AlertCircleIcon width="30" height="30" />
      </span>
      <h2>历史记录暂时打不开</h2>
      <p>{getReadErrorMessage(error)}</p>
      <button type="button" className={styles.retryButton} onClick={onRetry}>
        <RotateCcwIcon width="18" height="18" />
        重新读取
      </button>
    </section>
  );
}

function Overview({
  repository,
  todayKey,
}: {
  repository: TaskRepository;
  todayKey: string;
}) {
  const querySummaries = useCallback(async (): Promise<DaySummary[]> => {
    const dateKeys = await repository.getDateKeys();
    return Promise.all(dateKeys.map((dateKey) => repository.getDaySummary(dateKey)));
  }, [repository]);
  const {
    data: summaries,
    loading,
    error,
    retry,
  } = useLiveTaskQuery(querySummaries, []);

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="history-title">
        <span className={styles.heroShape} aria-hidden="true" />
        <div>
          <p className={styles.kicker}>
            <HistoryIcon width="16" height="16" />
            学习足迹
          </p>
          <h1 id="history-title" className={styles.title}>
            历史记录
          </h1>
          <p className={styles.subtitle}>
            按日期倒序，回看每天认真完成的作业与打卡时间。
          </p>
        </div>
        <span className={styles.dayCount}>
          已记录 <strong>{summaries.length}</strong> 天
        </span>
      </section>

      {loading ? <LoadingState /> : null}
      {error ? <ReadErrorState error={error} onRetry={retry} /> : null}

      {!loading && !error && summaries.length === 0 ? (
        <section className={styles.emptyPanel}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <CalendarIcon width="34" height="34" />
          </span>
          <h2>还没有历史记录</h2>
          <p>添加并保留每日作业后，这里会按日期出现完整回顾。</p>
          <a className={styles.homeLink} href="#/">
            <HomeIcon width="18" height="18" />
            去整理今天的作业
          </a>
        </section>
      ) : null}

      {!loading && !error && summaries.length > 0 ? (
        <ul className={styles.dayList} aria-label="按日期倒序的历史记录">
          {summaries.map((summary) => {
            const completed = summary.state === 'complete';

            return (
              <li key={summary.dateKey}>
                <a
                  className={styles.dayCard}
                  href={`#/history/${summary.dateKey}`}
                  aria-label={`查看 ${formatHistoryDate(summary.dateKey, todayKey)} 的记录`}
                >
                  <div className={styles.dateBlock}>
                    <span className={styles.relativeDate}>
                      {formatHistoryDate(summary.dateKey, todayKey)}
                    </span>
                    <span className={styles.fullDate}>
                      {formatHistoryDateFull(summary.dateKey)}
                    </span>
                  </div>

                  <div className={styles.dayProgress}>
                    <div className={styles.dayProgressTop}>
                      <p className={styles.dayCountText}>
                        <strong>{summary.completed}</strong>
                        <span> / {summary.total} 项完成</span>
                      </p>
                      <span
                        className={`${styles.statusBadge} ${
                          completed ? styles.statusComplete : ''
                        }`}
                      >
                        {completed
                          ? '全部完成'
                          : summary.completed === 0
                            ? '尚未开始'
                            : '进行中'}
                      </span>
                    </div>
                    <ProgressBar
                      value={summary.percent}
                      label={`${formatHistoryDate(summary.dateKey, todayKey)}完成进度`}
                      tone={completed ? 'success' : 'default'}
                    />
                  </div>

                  <span className={styles.chevron} aria-hidden="true">
                    <ChevronRightIcon />
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function TaskHistoryItem({ task }: { task: Task }) {
  const completedTime = task.completedAt
    ? formatCompletedTime(task.completedAt)
    : '';
  const needsRevision = task.needsRevision;

  return (
    <li
      className={`${styles.taskItem} ${
        task.completed ? styles.taskDone : ''
      } ${needsRevision ? styles.taskNeedsRevision : ''}`}
    >
      <span
        className={`${styles.taskCheck} ${
          task.completed ? styles.taskCheckDone : ''
        } ${needsRevision ? styles.taskCheckRevision : ''}`}
        aria-hidden="true"
      >
        {task.completed ? (
          <CheckIcon width="18" height="18" />
        ) : needsRevision ? (
          <RotateCcwIcon width="16" height="16" />
        ) : null}
      </span>
      <div className={styles.taskBody}>
        <div className={styles.taskMeta}>
          <span className={`${styles.subject} ${SUBJECT_CLASS[task.subject]}`}>
            {SUBJECT_LABELS[task.subject]}
          </span>
          <span
            className={`${styles.priority} ${
              PRIORITY_CLASS[task.priority]
            }`}
          >
            {PRIORITY_LABELS[task.priority]}
          </span>
          {task.completed ? (
            <span className={styles.doneLabel}>
              {task.revisionCount > 0 ? '已订正' : '已完成'}
            </span>
          ) : needsRevision ? (
            <span className={styles.revisionLabel}>待订正</span>
          ) : (
            <span className={styles.undoneLabel}>未完成</span>
          )}
        </div>
        <p className={styles.taskContent}>{task.content}</p>
      </div>
      <span className={styles.taskTime}>
        {task.completed ? (
          <>
            <ClockIcon width="15" height="15" />
            {completedTime
              ? `${
                  task.revisionCount > 0 ? '订正完成于' : '完成于'
                } ${completedTime}`
              : task.revisionCount > 0
                ? '已订正'
                : '已完成'}
          </>
        ) : needsRevision ? (
          '待订正后重新打卡'
        ) : (
          '没有完成记录'
        )}
      </span>
    </li>
  );
}

function Detail({
  repository,
  dateKey,
  todayKey,
}: {
  repository: TaskRepository;
  dateKey: string;
  todayKey: string;
}) {
  const queryByDate = useCallback(
    () => repository.getByDate(dateKey),
    [repository, dateKey],
  );
  const { data: tasks, loading, error, retry } = useLiveTaskQuery(queryByDate, []);
  const progress = getTaskProgress(tasks);

  return (
    <div className={styles.page}>
      <div className={styles.backRow}>
        <a className={styles.backLink} href="#/history">
          <ArrowLeftIcon width="18" height="18" />
          返回历史记录
        </a>
      </div>

      <section className={styles.detailHero} aria-labelledby="history-detail-title">
        <p className={styles.kicker}>单日回顾</p>
        <h1 id="history-detail-title" className={styles.detailTitle}>
          {formatDateHeading(dateKey)}
        </h1>
        <p className={styles.detailDate}>{formatHistoryDateFull(dateKey)}</p>

        {!loading && !error ? (
          <div className={styles.detailProgress}>
            <div className={styles.detailProgressTop}>
              <p>
                已完成 <strong>{progress.completed}</strong> / {progress.total} 项
              </p>
              <span>{progress.percent}%</span>
            </div>
            <ProgressBar
              value={progress.percent}
              label={`${formatHistoryDate(dateKey, todayKey)}的完成进度`}
              tone={progress.state === 'complete' ? 'success' : 'default'}
            />
          </div>
        ) : null}
      </section>

      {loading ? <LoadingState /> : null}
      {error ? <ReadErrorState error={error} onRetry={retry} /> : null}

      {!loading && !error ? (
        <section className={styles.detailCard} aria-labelledby="day-task-title">
          <div className={styles.detailCardHeader}>
            <div>
              <p className={styles.cardKicker}>当天作业</p>
              <h2 id="day-task-title">
                {formatHistoryDate(dateKey, todayKey)}的清单
              </h2>
            </div>
            <span className={styles.itemCount}>{tasks.length} 项</span>
          </div>

          {tasks.length === 0 ? (
            <div className={styles.emptyDay}>
              <p>这一天的作业记录已经不存在。</p>
              <a href="#/history">返回历史记录</a>
            </div>
          ) : (
            <ul className={styles.taskList}>
              {tasks.map((task) => (
                <TaskHistoryItem key={task.id} task={task} />
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

export function HistoryPage({ repository, dateKey, todayKey }: HistoryPageProps) {
  if (dateKey) {
    return <Detail repository={repository} dateKey={dateKey} todayKey={todayKey} />;
  }

  return <Overview repository={repository} todayKey={todayKey} />;
}

