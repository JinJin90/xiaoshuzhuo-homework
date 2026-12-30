import Dexie, { type EntityTable } from 'dexie';

import {
  isPriority,
  type Priority,
  type Task,
} from '../domain/task';

export const DATABASE_NAME = 'homework-checkin';
export const DATABASE_VERSION = 2;

export const TASK_STORES_V1 = {
  tasks: 'id, dateKey, [dateKey+completed], updatedAt',
};

export const TASK_STORES = {
  tasks: 'id, dateKey, [dateKey+completed], [dateKey+position], updatedAt',
};

export interface DatabaseOptions {
  name?: string;
  schemaVersion?: 1 | 2;
}

export class HomeworkDatabase extends Dexie {
  tasks!: EntityTable<Task, 'id'>;

  constructor({
    name = DATABASE_NAME,
    schemaVersion = DATABASE_VERSION,
  }: DatabaseOptions = {}) {
    super(name);

    this.version(1).stores(TASK_STORES_V1);

    if (schemaVersion >= 2) {
      this.version(2)
        .stores(TASK_STORES)
        .upgrade(async (transaction) => {
          type LegacyTask = Omit<
            Task,
            | 'priority'
            | 'position'
            | 'needsRevision'
            | 'revisionCount'
            | 'revisionRequestedAt'
          > &
            Partial<
              Pick<
                Task,
                | 'priority'
                | 'position'
                | 'needsRevision'
                | 'revisionCount'
                | 'revisionRequestedAt'
              >
            >;

          const table = transaction.table<LegacyTask, string>('tasks');
          const tasks = await table.toArray();
          const positionByDate = new Map<string, number>();

          tasks.sort((left, right) => {
            const dateOrder = left.dateKey.localeCompare(right.dateKey);
            if (dateOrder !== 0) {
              return dateOrder;
            }

            return left.createdAt.localeCompare(right.createdAt);
          });

          for (const task of tasks) {
            const nextPosition = positionByDate.get(task.dateKey) ?? 0;
            positionByDate.set(task.dateKey, nextPosition + 1);
            const priority: Priority = isPriority(task.priority)
              ? task.priority
              : 'medium';

            await table.put({
              ...task,
              priority,
              position:
                typeof task.position === 'number' ? task.position : nextPosition,
              needsRevision: task.needsRevision ?? false,
              revisionCount: task.revisionCount ?? 0,
              revisionRequestedAt: task.revisionRequestedAt ?? null,
              updatedAt: task.updatedAt || task.createdAt,
            });
          }
        });
    }
  }
}

