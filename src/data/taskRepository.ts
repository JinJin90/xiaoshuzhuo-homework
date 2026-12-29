import type { HomeworkDatabase } from './database';
import {
  createTask,
  setTaskCompleted,
  sortTasksForDisplay,
  summarizeTasks,
  updateTask,
  type DaySummary,
  type Task,
  type TaskDraft,
} from '../domain/task';

export class TaskNotFoundError extends Error {
  constructor(id: string) {
    super(`未找到作业：${id}`);
    this.name = 'TaskNotFoundError';
  }
}

export interface TaskRepository {
  add(dateKey: string, draft: TaskDraft): Promise<Task>;
  update(id: string, draft: TaskDraft): Promise<Task>;
  remove(id: string): Promise<void>;
  setCompleted(id: string, completed: boolean): Promise<Task>;
  getByDate(dateKey: string): Promise<Task[]>;
  getDateKeys(): Promise<string[]>;
  getDaySummary(dateKey: string): Promise<DaySummary>;
}

export interface RepositoryDependencies {
  now?: () => Date;
  createId?: () => string;
}

export class DexieTaskRepository implements TaskRepository {
  private readonly now: () => Date;
  private readonly createId: () => string;

  constructor(
    private readonly database: HomeworkDatabase,
    dependencies: RepositoryDependencies = {},
  ) {
    this.now = dependencies.now ?? (() => new Date());
    this.createId = dependencies.createId ?? (() => crypto.randomUUID());
  }

  async add(dateKey: string, draft: TaskDraft): Promise<Task> {
    const task = createTask({
      dateKey,
      draft,
      now: this.now(),
      id: this.createId(),
    });

    await this.database.transaction('rw', this.database.tasks, async () => {
      await this.database.tasks.add(task);
    });

    return task;
  }

  async update(id: string, draft: TaskDraft): Promise<Task> {
    return this.database.transaction('rw', this.database.tasks, async () => {
      const task = await this.database.tasks.get(id);

      if (!task) {
        throw new TaskNotFoundError(id);
      }

      const updatedTask = updateTask(task, draft, this.now());
      await this.database.tasks.put(updatedTask);
      return updatedTask;
    });
  }

  async remove(id: string): Promise<void> {
    await this.database.transaction('rw', this.database.tasks, async () => {
      const task = await this.database.tasks.get(id);

      if (!task) {
        throw new TaskNotFoundError(id);
      }

      await this.database.tasks.delete(id);
    });
  }

  async setCompleted(id: string, completed: boolean): Promise<Task> {
    return this.database.transaction('rw', this.database.tasks, async () => {
      const task = await this.database.tasks.get(id);

      if (!task) {
        throw new TaskNotFoundError(id);
      }

      const updatedTask = setTaskCompleted(task, completed, this.now());
      await this.database.tasks.put(updatedTask);
      return updatedTask;
    });
  }

  async getByDate(dateKey: string): Promise<Task[]> {
    return this.database.transaction('r', this.database.tasks, async () => {
      const tasks = await this.database.tasks
        .where('dateKey')
        .equals(dateKey)
        .toArray();

      return sortTasksForDisplay(tasks);
    });
  }

  async getDateKeys(): Promise<string[]> {
    const keys = await this.database.tasks.orderBy('dateKey').uniqueKeys();

    return keys.map(String).sort((left, right) => right.localeCompare(left));
  }

  async getDaySummary(dateKey: string): Promise<DaySummary> {
    const tasks = await this.getByDate(dateKey);
    return summarizeTasks(dateKey, tasks);
  }
}

