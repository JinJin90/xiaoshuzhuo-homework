import type { HomeworkDatabase } from './database';
import {
  createTask,
  mergeTasksByPriority,
  requestTaskRevision,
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
  addMany(dateKey: string, drafts: readonly TaskDraft[]): Promise<Task[]>;
  update(id: string, draft: TaskDraft): Promise<Task>;
  remove(id: string): Promise<void>;
  setCompleted(id: string, completed: boolean): Promise<Task>;
  requestRevision(id: string): Promise<Task>;
  reorder(dateKey: string, orderedIds: readonly string[]): Promise<void>;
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
    const [task] = await this.addMany(dateKey, [draft]);
    return task;
  }

  async addMany(
    dateKey: string,
    drafts: readonly TaskDraft[],
  ): Promise<Task[]> {
    if (drafts.length === 0) {
      return [];
    }

    const now = this.now();
    const createdTasks = drafts.map((draft) =>
      createTask({
        dateKey,
        draft,
        now,
        id: this.createId(),
      }),
    );
    const createdIds = new Set(createdTasks.map((task) => task.id));

    return this.database.transaction('rw', this.database.tasks, async () => {
      const existingTasks = await this.database.tasks
        .where('dateKey')
        .equals(dateKey)
        .toArray();
      const existingById = new Map(existingTasks.map((task) => [task.id, task]));
      const mergedTasks = mergeTasksByPriority(existingTasks, createdTasks).map(
        (task, position) => {
          const existing = existingById.get(task.id);

          if (existing && existing.position !== position) {
            return { ...task, updatedAt: now.toISOString() };
          }

          return task;
        },
      );

      await this.database.tasks.bulkPut(mergedTasks);
      return mergedTasks.filter((task) => createdIds.has(task.id));
    });
  }

  async update(id: string, draft: TaskDraft): Promise<Task> {
    return this.database.transaction('rw', this.database.tasks, async () => {
      const task = await this.database.tasks.get(id);

      if (!task) {
        throw new TaskNotFoundError(id);
      }

      const updatedTask = updateTask(task, draft, this.now());

      if (updatedTask.priority !== task.priority) {
        const dayTasks = await this.database.tasks
          .where('dateKey')
          .equals(task.dateKey)
          .toArray();
        const remainingTasks = dayTasks.filter((item) => item.id !== task.id);
        const nowIso = updatedTask.updatedAt;
        const mergedTasks = mergeTasksByPriority(remainingTasks, [
          updatedTask,
        ]).map((item, position) => {
          const existing = dayTasks.find((candidate) => candidate.id === item.id);

          if (existing && existing.position !== position) {
            return { ...item, updatedAt: nowIso };
          }

          return item;
        });

        await this.database.tasks.bulkPut(mergedTasks);
        return (
          mergedTasks.find((item) => item.id === updatedTask.id) ?? updatedTask
        );
      }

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

  async requestRevision(id: string): Promise<Task> {
    return this.database.transaction('rw', this.database.tasks, async () => {
      const task = await this.database.tasks.get(id);

      if (!task) {
        throw new TaskNotFoundError(id);
      }

      const updatedTask = requestTaskRevision(task, this.now());
      await this.database.tasks.put(updatedTask);
      return updatedTask;
    });
  }

  async reorder(dateKey: string, orderedIds: readonly string[]): Promise<void> {
    await this.database.transaction('rw', this.database.tasks, async () => {
      const tasks = await this.database.tasks
        .where('dateKey')
        .equals(dateKey)
        .toArray();
      const taskById = new Map(tasks.map((task) => [task.id, task]));
      const orderedTasks: Task[] = [];
      const seenIds = new Set<string>();

      for (const id of orderedIds) {
        const task = taskById.get(id);
        if (task && !seenIds.has(id)) {
          orderedTasks.push(task);
          seenIds.add(id);
        }
      }

      for (const task of sortTasksForDisplay(tasks)) {
        if (!seenIds.has(task.id)) {
          orderedTasks.push(task);
        }
      }

      const nowIso = this.now().toISOString();
      await this.database.tasks.bulkPut(
        orderedTasks.map((task, position) => ({
          ...task,
          position,
          updatedAt: task.position === position ? task.updatedAt : nowIso,
        })),
      );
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

