export const SUBJECT_VALUES = ['chinese', 'math', 'english', 'other'] as const;

export type Subject = (typeof SUBJECT_VALUES)[number];

export const SUBJECT_LABELS: Record<Subject, string> = {
  chinese: '语文',
  math: '数学',
  english: '英语',
  other: '其他',
};

export const PRIORITY_VALUES = ['high', 'medium', 'low'] as const;

export type Priority = (typeof PRIORITY_VALUES)[number];

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: '优先',
  medium: '普通',
  low: '稍后',
};

export type TaskStatus = 'pending' | 'completed' | 'needs-revision';

export interface Task {
  id: string;
  dateKey: string;
  subject: Subject;
  content: string;
  priority: Priority;
  position: number;
  completed: boolean;
  completedAt: string | null;
  needsRevision: boolean;
  revisionCount: number;
  revisionRequestedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskInput {
  subject: Subject;
  content: string;
  priority: Priority;
}

export type TaskDraft = {
  subject: Subject | string;
  content: string;
  priority?: Priority | string;
};

export interface TaskInputErrors {
  subject?: string;
  content?: string;
  priority?: string;
}

export type TaskValidationResult =
  | { ok: true; data: TaskInput }
  | { ok: false; errors: TaskInputErrors };

export type ProgressState = 'empty' | 'in-progress' | 'complete';

export interface TaskProgress {
  total: number;
  completed: number;
  remaining: number;
  percent: number;
  state: ProgressState;
}

export interface DaySummary extends TaskProgress {
  dateKey: string;
}

export interface HistoryDay extends DaySummary {
  tasks: Task[];
}

export function isSubject(value: unknown): value is Subject {
  return (
    typeof value === 'string' &&
    (SUBJECT_VALUES as readonly string[]).includes(value)
  );
}

export function isPriority(value: unknown): value is Priority {
  return (
    typeof value === 'string' &&
    (PRIORITY_VALUES as readonly string[]).includes(value)
  );
}

export function validateTaskInput(draft: TaskDraft): TaskValidationResult {
  const errors: TaskInputErrors = {};
  const content = draft.content.trim();
  const priority = draft.priority ?? 'medium';

  if (!content) {
    errors.content = '请输入作业内容';
  }

  if (!isSubject(draft.subject)) {
    errors.subject = '请选择科目';
  }

  if (!isPriority(priority)) {
    errors.priority = '请选择优先级';
  }

  if (
    Object.keys(errors).length > 0 ||
    !isSubject(draft.subject) ||
    !isPriority(priority)
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      subject: draft.subject,
      content,
      priority,
    },
  };
}

function requireValidInput(draft: TaskDraft): TaskInput {
  const result = validateTaskInput(draft);

  if (!result.ok) {
    throw new Error(Object.values(result.errors).join('；'));
  }

  return result.data;
}

interface CreateTaskOptions {
  dateKey: string;
  draft: TaskDraft;
  now?: Date;
  id?: string;
  position?: number;
}

export function createTask({
  dateKey,
  draft,
  now = new Date(),
  id = crypto.randomUUID(),
  position = 0,
}: CreateTaskOptions): Task {
  const input = requireValidInput(draft);
  const timestamp = now.toISOString();

  return {
    id,
    dateKey,
    subject: input.subject,
    content: input.content,
    priority: input.priority,
    position,
    completed: false,
    completedAt: null,
    needsRevision: false,
    revisionCount: 0,
    revisionRequestedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function updateTask(
  task: Task,
  draft: TaskDraft,
  now: Date = new Date(),
): Task {
  const input = requireValidInput(draft);

  return {
    ...task,
    subject: input.subject,
    content: input.content,
    priority: input.priority,
    updatedAt: now.toISOString(),
  };
}

export function setTaskCompleted(
  task: Task,
  completed: boolean,
  now: Date = new Date(),
): Task {
  if (completed && task.completed && !task.needsRevision) {
    return task;
  }

  if (!completed && (!task.completed || task.needsRevision)) {
    return task;
  }

  return {
    ...task,
    completed,
    completedAt: completed ? now.toISOString() : null,
    needsRevision: false,
    revisionRequestedAt: null,
    updatedAt: now.toISOString(),
  };
}

export function requestTaskRevision(
  task: Task,
  now: Date = new Date(),
): Task {
  if (!task.completed || task.needsRevision) {
    return task;
  }

  return {
    ...task,
    completed: false,
    completedAt: null,
    needsRevision: true,
    revisionCount: task.revisionCount + 1,
    revisionRequestedAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export function getTaskStatus(task: Task): TaskStatus {
  if (task.completed) {
    return 'completed';
  }

  return task.needsRevision ? 'needs-revision' : 'pending';
}

export function sortTasksForDisplay(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((left, right) => {
    const positionOrder = left.position - right.position;

    if (positionOrder !== 0) {
      return positionOrder;
    }

    const createdOrder = left.createdAt.localeCompare(right.createdAt);
    return createdOrder !== 0 ? createdOrder : left.id.localeCompare(right.id);
  });
}

function getPriorityInsertionIndex(tasks: readonly Task[], priority: Priority): number {
  if (priority === 'high') {
    const firstLowerPriority = tasks.findIndex((task) => task.priority !== 'high');
    return firstLowerPriority === -1 ? tasks.length : firstLowerPriority;
  }

  if (priority === 'medium') {
    const firstLowPriority = tasks.findIndex((task) => task.priority === 'low');
    return firstLowPriority === -1 ? tasks.length : firstLowPriority;
  }

  return tasks.length;
}

export function mergeTasksByPriority(
  existingTasks: readonly Task[],
  incomingTasks: readonly Task[],
): Task[] {
  const ordered = sortTasksForDisplay(existingTasks);

  for (const task of incomingTasks) {
    const insertionIndex = getPriorityInsertionIndex(ordered, task.priority);
    ordered.splice(insertionIndex, 0, task);
  }

  return ordered.map((task, position) => ({ ...task, position }));
}

export function getTaskProgress(tasks: readonly Task[]): TaskProgress {
  const total = tasks.length;
  const completed = tasks.filter((task) => task.completed).length;
  const remaining = total - completed;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
  const state: ProgressState =
    total === 0 ? 'empty' : completed === total ? 'complete' : 'in-progress';

  return { total, completed, remaining, percent, state };
}

export function getEncouragement(progress: TaskProgress): string {
  if (progress.state === 'empty') {
    return '添加第一项作业，今天的学习清单就开始啦。';
  }

  if (progress.state === 'complete') {
    return '今天的作业全部完成，太棒了！';
  }

  if (progress.completed === 0) {
    return '第一项完成后，进度就会动起来。';
  }

  if (progress.percent >= 75) {
    return '快完成了，再坚持一下！';
  }

  if (progress.percent >= 50) {
    return '已经完成一半啦，继续加油！';
  }

  return '每完成一项，都离轻松玩耍更近一步。';
}

export function summarizeTasks(
  dateKey: string,
  tasks: readonly Task[],
): DaySummary {
  return {
    dateKey,
    ...getTaskProgress(tasks),
  };
}

export function groupTasksByDate(tasks: readonly Task[]): HistoryDay[] {
  const tasksByDate = new Map<string, Task[]>();

  for (const task of tasks) {
    const dayTasks = tasksByDate.get(task.dateKey) ?? [];
    dayTasks.push(task);
    tasksByDate.set(task.dateKey, dayTasks);
  }

  return [...tasksByDate.entries()]
    .sort(([leftDate], [rightDate]) => rightDate.localeCompare(leftDate))
    .map(([dateKey, dayTasks]) => ({
      dateKey,
      ...getTaskProgress(dayTasks),
      tasks: sortTasksForDisplay(dayTasks),
    }));
}

