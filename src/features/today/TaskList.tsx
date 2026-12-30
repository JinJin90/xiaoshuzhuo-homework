import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import styles from './TaskList.module.css';
import {
  CheckIcon,
  ClipboardCheckIcon,
  ClockIcon,
  EditIcon,
  GripVerticalIcon,
  PlusIcon,
  RotateCcwIcon,
  TrashIcon,
} from '../../components/icons';
import { formatCompletedTime } from '../../domain/date';
import {
  PRIORITY_LABELS,
  SUBJECT_LABELS,
  getTaskStatus,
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

interface TaskListProps {
  tasks: Task[];
  pendingTaskId: string | null;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onRequestRevision: (task: Task) => void;
  onReorder: (orderedIds: readonly string[]) => Promise<boolean>;
}

interface DragState {
  id: string;
  origin: Task[];
}

function taskIdsMatch(left: readonly Task[], right: readonly Task[]): boolean {
  return (
    left.length === right.length &&
    left.every((task, index) => task.id === right[index].id)
  );
}

export function TaskList({
  tasks,
  pendingTaskId,
  onToggle,
  onEdit,
  onDelete,
  onRequestRevision,
  onReorder,
}: TaskListProps) {
  const [orderedTasks, setOrderedTasks] = useState(tasks);
  const orderedTasksRef = useRef(tasks);
  const dragStateRef = useRef<DragState | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  useEffect(() => {
    if (!dragStateRef.current) {
      orderedTasksRef.current = tasks;
      setOrderedTasks(tasks);
    }
  }, [tasks]);

  useEffect(
    () => () => {
      dragCleanupRef.current?.();
    },
    [],
  );

  const focusTaskForm = () => {
    const input = document.getElementById('task-content');
    input?.focus();
    input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const commitOrder = (nextTasks: Task[], fallbackTasks: Task[]) => {
    orderedTasksRef.current = nextTasks;
    setOrderedTasks(nextTasks);
    void onReorder(nextTasks.map((task) => task.id)).then((saved) => {
      if (!saved) {
        orderedTasksRef.current = fallbackTasks;
        setOrderedTasks(fallbackTasks);
      }
    });
  };

  const handleDragStart = (
    event: ReactPointerEvent<HTMLButtonElement>,
    task: Task,
  ) => {
    if (event.button !== 0 || orderedTasks.length < 2) {
      return;
    }

    event.preventDefault();
    dragCleanupRef.current?.();
    const origin = orderedTasksRef.current;
    dragStateRef.current = {
      id: task.id,
      origin,
    };
    setDraggingId(task.id);
    const pointerId = event.pointerId;

    const moveAtPoint = (clientX: number, clientY: number) => {
      const activeDrag = dragStateRef.current;
      if (!activeDrag) {
        return;
      }

      const target = document
        .elementFromPoint(clientX, clientY)
        ?.closest<HTMLElement>('[data-task-id]');
      const targetId = target?.dataset.taskId;

      if (!target || !targetId || targetId === activeDrag.id) {
        return;
      }

      const targetRect = target.getBoundingClientRect();
      const insertAfter = clientY > targetRect.top + targetRect.height / 2;
      const current = orderedTasksRef.current;
      const dragged = current.find((item) => item.id === activeDrag.id);
      const withoutDragged = current.filter(
        (item) => item.id !== activeDrag.id,
      );
      const targetIndex = withoutDragged.findIndex(
        (item) => item.id === targetId,
      );

      if (!dragged || targetIndex < 0) {
        return;
      }

      const next = [...withoutDragged];
      next.splice(targetIndex + (insertAfter ? 1 : 0), 0, dragged);
      orderedTasksRef.current = next;
      setOrderedTasks(next);
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) {
        return;
      }

      moveEvent.preventDefault();
      moveAtPoint(moveEvent.clientX, moveEvent.clientY);
    };

    const finish = (cancelled: boolean) => {
      const cleanup = dragCleanupRef.current;
      cleanup?.();
      dragCleanupRef.current = null;
      const activeDrag = dragStateRef.current;
      dragStateRef.current = null;
      setDraggingId(null);

      if (!activeDrag) {
        return;
      }

      if (cancelled) {
        orderedTasksRef.current = activeDrag.origin;
        setOrderedTasks(activeDrag.origin);
        return;
      }

      const nextTasks = orderedTasksRef.current;
      if (!taskIdsMatch(activeDrag.origin, nextTasks)) {
        commitOrder(nextTasks, activeDrag.origin);
      }
    };

    const handlePointerUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId === pointerId) {
        finish(false);
      }
    };

    const handlePointerCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId === pointerId) {
        finish(true);
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    dragCleanupRef.current = cleanup;
  };

  const handleDragKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    task: Task,
  ) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
      return;
    }

    event.preventDefault();
    const current = orderedTasksRef.current;
    const currentIndex = current.findIndex((item) => item.id === task.id);
    const targetIndex = currentIndex + (event.key === 'ArrowUp' ? -1 : 1);

    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= current.length) {
      return;
    }

    const next = [...current];
    [next[currentIndex], next[targetIndex]] = [
      next[targetIndex],
      next[currentIndex],
    ];
    commitOrder(next, current);
  };

  return (
    <section className={styles.card} aria-labelledby="task-list-title">
      <div className={styles.header}>
        <div>
          <p className={styles.kicker}>按顺序逐项完成</p>
          <h2 id="task-list-title" className={styles.title}>
            今日作业
          </h2>
        </div>
        <span className={styles.count} aria-label={`共 ${orderedTasks.length} 项作业`}>
          {orderedTasks.length} 项
        </span>
      </div>

      {orderedTasks.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <ClipboardCheckIcon width="26" height="26" />
          </span>
          <h3>今天还没有作业</h3>
          <p>填写作业内容和科目，第一项任务就会出现在这里。</p>
          <button type="button" className={styles.emptyButton} onClick={focusTaskForm}>
            <PlusIcon width="18" height="18" />
            添加第一项作业
          </button>
        </div>
      ) : (
        <ul className={styles.list} aria-label="今日作业列表，可拖动调整顺序">
          {orderedTasks.map((task) => {
            const pending = pendingTaskId === task.id;
            const status = getTaskStatus(task);
            const needsRevision = status === 'needs-revision';
            const completedTime = task.completedAt
              ? formatCompletedTime(task.completedAt)
              : '';
            const dragging = draggingId === task.id;

            return (
              <li
                key={task.id}
                data-task-id={task.id}
                className={`${styles.item} ${
                  task.priority === 'high'
                    ? styles.itemHigh
                    : task.priority === 'low'
                      ? styles.itemLow
                      : ''
                } ${
                  task.completed ? styles.done : ''
                } ${needsRevision ? styles.needsRevision : ''} ${
                  dragging ? styles.dragging : ''
                }`}
              >
                <div className={styles.tags}>
                  <span
                    className={`${styles.subject} ${
                      SUBJECT_CLASS[task.subject]
                    }`}
                  >
                    {SUBJECT_LABELS[task.subject]}
                  </span>
                  <span
                    className={`${styles.priorityTag} ${
                      PRIORITY_CLASS[task.priority]
                    }`}
                  >
                    {PRIORITY_LABELS[task.priority]}
                  </span>
                </div>

                <div className={styles.contentWrap}>
                  <p className={styles.content}>{task.content}</p>
                  {needsRevision ? (
                    <span className={styles.revisionHint}>
                      <RotateCcwIcon width="14" height="14" />
                      请订正后再次打卡
                    </span>
                  ) : task.completed ? (
                    <div className={styles.completedRow}>
                      <span className={styles.completedTime}>
                        <ClockIcon width="14" height="14" />
                        {completedTime
                          ? `${task.revisionCount > 0 ? '订正完成于' : '完成于'} ${completedTime}`
                          : task.revisionCount > 0
                            ? '已订正'
                            : '已完成'}
                      </span>
                      <button
                        type="button"
                        className={styles.revisionButton}
                        onClick={() => onRequestRevision(task)}
                        disabled={pending}
                      >
                        需要订正
                      </button>
                    </div>
                  ) : null}
                </div>

                <div className={styles.tools}>
                  <button
                    type="button"
                    className={`${styles.iconButton} ${styles.dragHandle}`}
                    aria-label={`调整顺序：${task.content}`}
                    title="拖动调整顺序；也可按上下方向键"
                    onPointerDown={(event) => handleDragStart(event, task)}
                    onKeyDown={(event) => handleDragKeyDown(event, task)}
                    disabled={pending || orderedTasks.length < 2}
                  >
                    <GripVerticalIcon width="18" height="18" />
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={`修改：${task.content}`}
                    title="修改作业"
                    onClick={() => onEdit(task)}
                  >
                    <EditIcon width="18" height="18" />
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={`删除：${task.content}`}
                    title="删除作业"
                    onClick={() => onDelete(task)}
                  >
                    <TrashIcon width="18" height="18" />
                  </button>
                </div>

                <button
                  type="button"
                  className={`${styles.checkButton} ${
                    needsRevision
                      ? styles.revisionCheckButton
                      : task.completed
                        ? styles.undoButton
                        : ''
                  }`}
                  aria-label={
                    needsRevision
                      ? `完成订正：${task.content}`
                      : task.completed
                        ? `撤销打卡：${task.content}`
                        : `完成打卡：${task.content}`
                  }
                  aria-pressed={task.completed}
                  onClick={() => onToggle(task)}
                  disabled={pending}
                >
                  <CheckIcon width="18" height="18" />
                  {pending
                    ? '正在保存…'
                    : needsRevision
                      ? '订正完成'
                      : task.completed
                        ? '撤销打卡'
                        : '完成打卡'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

