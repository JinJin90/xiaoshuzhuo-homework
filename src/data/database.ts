import Dexie, { type EntityTable } from 'dexie';

import type { Task } from '../domain/task';

export const DATABASE_NAME = 'homework-checkin';
export const DATABASE_VERSION = 1;

export const TASK_STORES = {
  tasks: 'id, dateKey, [dateKey+completed], updatedAt',
};

export interface DatabaseOptions {
  name?: string;
  schemaVersion?: 1 | 2;
}

export class HomeworkDatabase extends Dexie {
  tasks!: EntityTable<Task, 'id'>;

  constructor({ name = DATABASE_NAME, schemaVersion = DATABASE_VERSION }: DatabaseOptions = {}) {
    super(name);

    this.version(1).stores(TASK_STORES);

    if (schemaVersion >= 2) {
      this.version(2)
        .stores(TASK_STORES)
        .upgrade(async (transaction) => {
          await transaction
            .table<Task>('tasks')
            .toCollection()
            .modify((task) => {
              task.updatedAt ||= task.createdAt;
            });
        });
    }
  }
}

