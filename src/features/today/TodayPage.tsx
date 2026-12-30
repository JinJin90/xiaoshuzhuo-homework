import { useCallback, useEffect, useRef, useState } from 'react';

import styles from './TodayPage.module.css';
import { TaskEditorDialog } from './TaskEditorDialog';
import { TaskForm } from './TaskForm';
import { TaskList } from './TaskList';
import { ConfirmDialog } from '../../components/Dialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { ProgressBar } from '../../components/ProgressBar';
import {
  AlertCircleIcon,
  BookOpenIcon,
  CalendarIcon,
  RotateCcwIcon,
  SparklesIcon,
} from '../../components/icons';
import { getReadErrorMessage, getStorageErrorMessage } from '../../data/errors';
import type { TaskRepository } from '../../data/taskRepository';
import { useLiveTaskQuery } from '../../data/useLiveTaskQuery';
import { formatDateHeading } from '../../domain/date';
import {
  getEncouragement,
  getTaskProgress,
  type Task,
  type TaskInput,
} from '../../domain/task';
import type { ScreenshotOcrService } from '../../services/screenshotOcr';

interface TodayPageProps {
  repository: TaskRepository;
  dateKey: string;
  ocrService: ScreenshotOcrService;
}

interface ActionError {
  message: string;
  retry: () => void;
}

export function TodayPage({
  repository,
  dateKey,
  ocrService,
}: TodayPageProps) {
  const queryByDate = useCallback(
    () => repository.getByDate(dateKey),
    [repository, dateKey],
  );
  const {
    data: tasks,
    loading,
    error: readError,
    retry: retryRead,
  } = useLiveTaskQuery(queryByDate, []);
  const progress = getTaskProgress(tasks);
  const encouragement = getEncouragement(progress);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [revisingTask, setRevisingTask] = useState<Task | null>(null);
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ActionError | null>(null);
  const [formExpanded, setFormExpanded] = useState(true);

  useEffect(
    () => () => {
      window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  const announce = useCallback((message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3_500);
  }, []);

  const runToggle = async (task: Task, completed: boolean) => {
    setActionError(null);
    setPendingTaskId(task.id);

    try {
      await repository.setCompleted(task.id, completed);
      const completingRevision = task.needsRevision && completed;
      announce(
        completingRevision
          ? `「${task.content}」订正完成`
          : completed
          ? `「${task.content}」完成打卡，如需返修可点“需要订正”`
          : `已撤销「${task.content}」的打卡`,
      );
    } catch (error) {
      setActionError({
        message: getStorageErrorMessage(error),
        retry: () => void runToggle(task, completed),
      });
    } finally {
      setPendingTaskId((current) => (current === task.id ? null : current));
    }
  };

  const runRevision = async (task: Task) => {
    setActionError(null);
    setPendingTaskId(task.id);

    try {
      await repository.requestRevision(task.id);
      announce(`「${task.content}」已标记为待订正`);
    } catch (error) {
      setActionError({
        message: getStorageErrorMessage(error),
        retry: () => void runRevision(task),
      });
    } finally {
      setPendingTaskId((current) => (current === task.id ? null : current));
    }
  };

  const runReorder = async (orderedIds: readonly string[]): Promise<boolean> => {
    setActionError(null);

    try {
      await repository.reorder(dateKey, orderedIds);
      announce('作业顺序已更新');
      return true;
    } catch (error) {
      setActionError({
        message: getStorageErrorMessage(error),
        retry: () => void runReorder(orderedIds),
      });
      return false;
    }
  };

  const runDelete = async (task: Task) => {
    setActionError(null);

    try {
      await repository.remove(task.id);
      announce(`已删除「${task.content}」`);
    } catch (error) {
      setActionError({
        message: getStorageErrorMessage(error),
        retry: () => void runDelete(task),
      });
    }
  };

  const handleAddMany = async (drafts: TaskInput[]) => {
    await repository.addMany(dateKey, drafts);
    announce(
      drafts.length > 1
        ? `已添加 ${drafts.length} 条作业`
        : '作业已添加到今天的清单',
    );
  };

  const handleUpdate = async (draft: TaskInput) => {
    if (!editingTask) {
      return;
    }

    await repository.update(editingTask.id, draft);
    setEditingTask(null);
    announce('作业修改已保存');
  };

  const handleConfirmDelete = () => {
    if (!deletingTask) {
      return;
    }

    const task = deletingTask;
    setDeletingTask(null);
    void runDelete(task);
  };

  const handleConfirmRevision = () => {
    if (!revisingTask) {
      return;
    }

    const task = revisingTask;
    setRevisingTask(null);
    void runRevision(task);
  };

  if (readError) {
    return (
      <div className={styles.page}>
        <section className={styles.errorPanel} role="alert">
          <span className={styles.errorIcon} aria-hidden="true">
            <AlertCircleIcon width="30" height="30" />
          </span>
          <p className={styles.kicker}>本地数据</p>
          <h1 className={styles.title}>今天的学习清单</h1>
          <p className={styles.errorText}>{getReadErrorMessage(readError)}</p>
          <button type="button" className={styles.retryButton} onClick={retryRead}>
            <RotateCcwIcon width="18" height="18" />
            重新读取
          </button>
        </section>
      </div>
    );
  }

  if (loading) {
    return (
      <div className={styles.page}>
        <section className={styles.loadingPanel} role="status" aria-busy="true">
          <span className={styles.loadingBook} aria-hidden="true">
            <BookOpenIcon width="30" height="30" />
          </span>
          <p className={styles.kicker}>正在打开小书桌</p>
          <h1 className={styles.title}>今天的学习清单</h1>
          <p className={styles.loadingText}>正在整理今天的作业…</p>
        </section>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <section
        className={`${styles.hero} ${
          progress.state === 'complete' ? styles.heroComplete : ''
        }`}
        aria-labelledby="today-title"
      >
        <span className={styles.heroDecorOne} aria-hidden="true" />
        <span className={styles.heroDecorTwo} aria-hidden="true" />

        <div className={styles.heroContent}>
          <p className={styles.dateLine}>
            <CalendarIcon width="17" height="17" />
            {formatDateHeading(dateKey)}
          </p>
          <h1 id="today-title" className={styles.heroTitle}>
            今天的学习清单
          </h1>
          <p className={styles.encouragement}>
            {progress.state === 'complete' ? (
              <SparklesIcon width="22" height="22" />
            ) : null}
            <span>{encouragement}</span>
          </p>
        </div>

        <div className={styles.progressCard}>
          <div
            className={styles.progressTop}
            aria-label={`已完成 ${progress.completed} 项，共 ${progress.total} 项`}
          >
            <div>
              <p className={styles.progressLabel}>已完成</p>
              <p className={styles.progressCount} data-testid="progress-count">
                <strong>{progress.completed}</strong>
                <span> / {progress.total} 项</span>
              </p>
            </div>
            <span className={styles.percent}>{progress.percent}%</span>
          </div>
          <ProgressBar
            value={progress.percent}
            label="今日作业完成进度"
            tone={progress.state === 'complete' ? 'success' : 'default'}
          />
          <p className={styles.remainingText}>
            {progress.state === 'empty'
              ? '添加作业后，这里会实时显示完成进度。'
              : progress.remaining === 0
                ? '所有任务都已打卡，可以安心休息啦。'
                : `还剩 ${progress.remaining} 项，一项一项来。`}
          </p>
        </div>
      </section>

      {notice ? (
        <p className={styles.notice} role="status" aria-live="polite">
          {notice}
        </p>
      ) : null}

      <div
        className={`${styles.layout} ${
          formExpanded ? '' : styles.layoutCollapsed
        }`}
      >
        <TaskForm
          onAddMany={handleAddMany}
          ocrService={ocrService}
          expanded={formExpanded}
          onToggleExpanded={() => setFormExpanded((current) => !current)}
        />
        <TaskList
          tasks={tasks}
          pendingTaskId={pendingTaskId}
          onToggle={(task) => void runToggle(task, !task.completed)}
          onEdit={setEditingTask}
          onDelete={setDeletingTask}
          onRequestRevision={setRevisingTask}
          onReorder={runReorder}
        />
      </div>

      {editingTask ? (
        <TaskEditorDialog
          key={editingTask.id}
          task={editingTask}
          onCancel={() => setEditingTask(null)}
          onSave={handleUpdate}
        />
      ) : null}

      {deletingTask ? (
        <ConfirmDialog
          title="删除这项作业？"
          description={`「${deletingTask.content}」删除后不会参与今天进度和历史记录，且无法恢复。`}
          confirmLabel="确认删除"
          destructive
          onCancel={() => setDeletingTask(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}

      {revisingTask ? (
        <ConfirmDialog
          title="标记为需要订正？"
          description={`「${revisingTask.content}」会从已完成变为待订正，今日进度会暂时减少 1 项；订正后再次打卡即可恢复。`}
          confirmLabel="标记待订正"
          onCancel={() => setRevisingTask(null)}
          onConfirm={handleConfirmRevision}
        />
      ) : null}

      {actionError ? (
        <ErrorNotice
          message={actionError.message}
          onRetry={actionError.retry}
          onDismiss={() => setActionError(null)}
          busy={pendingTaskId !== null}
        />
      ) : null}
    </div>
  );
}

