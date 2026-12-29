import styles from './TaskList.module.css';
import {
  ClockIcon,
  ClipboardCheckIcon,
  EditIcon,
  PlusIcon,
  TrashIcon,
  CheckIcon,
} from '../../components/icons';
import { formatCompletedTime } from '../../domain/date';
import {
  SUBJECT_LABELS,
  type Subject,
  type Task,
} from '../../domain/task';

const SUBJECT_CLASS: Record<Subject, string> = {
  chinese: styles.chinese,
  math: styles.math,
  english: styles.english,
  other: styles.other,
};

interface TaskListProps {
  tasks: Task[];
  pendingTaskId: string | null;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export function TaskList({
  tasks,
  pendingTaskId,
  onToggle,
  onEdit,
  onDelete,
}: TaskListProps) {
  const focusTaskForm = () => {
    const input = document.getElementById('task-content');
    input?.focus();
    input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <section className={styles.card} aria-labelledby="task-list-title">
      <div className={styles.header}>
        <div>
          <p className={styles.kicker}>逐项完成</p>
          <h2 id="task-list-title" className={styles.title}>
            今日作业
          </h2>
        </div>
        <span className={styles.count} aria-label={`共 ${tasks.length} 项作业`}>
          {tasks.length} 项
        </span>
      </div>

      {tasks.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <ClipboardCheckIcon width="32" height="32" />
          </span>
          <h3>今天还没有作业</h3>
          <p>填写作业内容和科目，第一项任务就会出现在这里。</p>
          <button type="button" className={styles.emptyButton} onClick={focusTaskForm}>
            <PlusIcon width="18" height="18" />
            添加第一项作业
          </button>
        </div>
      ) : (
        <ul className={styles.list}>
          {tasks.map((task) => {
            const pending = pendingTaskId === task.id;
            const completedTime = task.completedAt
              ? formatCompletedTime(task.completedAt)
              : '';

            return (
              <li
                key={task.id}
                className={`${styles.item} ${
                  task.completed ? styles.done : ''
                }`}
              >
                <div className={styles.itemMain}>
                  <span
                    className={`${styles.subject} ${
                      SUBJECT_CLASS[task.subject]
                    }`}
                  >
                    {SUBJECT_LABELS[task.subject]}
                  </span>
                  <p className={styles.content}>{task.content}</p>
                  <div className={styles.tools}>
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
                </div>

                <div className={styles.itemFooter}>
                  {task.completed ? (
                    <span className={styles.completedTime}>
                      <ClockIcon width="15" height="15" />
                      {completedTime ? `完成于 ${completedTime}` : '已完成'}
                    </span>
                  ) : (
                    <span className={styles.pendingHint}>完成后点这里打卡</span>
                  )}
                  <button
                    type="button"
                    className={`${styles.checkButton} ${
                      task.completed ? styles.undoButton : ''
                    }`}
                    aria-label={
                      task.completed
                        ? `撤销打卡：${task.content}`
                        : `完成打卡：${task.content}`
                    }
                    aria-pressed={task.completed}
                    onClick={() => onToggle(task)}
                    disabled={pending}
                  >
                    <CheckIcon width="19" height="19" />
                    {pending
                      ? '正在保存…'
                      : task.completed
                        ? '撤销打卡'
                        : '完成打卡'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

