import { afterEach, describe, expect, it } from 'vitest';

import { HomeworkDatabase } from '../../src/data/database';
import {
  DexieTaskRepository,
  TaskNotFoundError,
} from '../../src/data/taskRepository';

const databases: HomeworkDatabase[] = [];
const databaseNames: string[] = [];

function uniqueName(label: string): string {
  const name = `homework-test-${label}-${crypto.randomUUID()}`;
  databaseNames.push(name);
  return name;
}

function createDatabase(name: string, schemaVersion: 1 | 2 = 1): HomeworkDatabase {
  const database = new HomeworkDatabase({ name, schemaVersion });
  databases.push(database);
  return database;
}

afterEach(async () => {
  for (const database of databases.splice(0)) {
    database.close();
  }

  for (const name of databaseNames.splice(0)) {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => resolve();
    });
  }
});

describe('Dexie 作业仓储', () => {
  it('完成新增、修改、打卡、撤销、删除和按日期查询', async () => {
    const database = createDatabase(uniqueName('crud'));
    let time = new Date('2026-12-29T08:00:00.000Z');
    let id = 0;
    const repository = new DexieTaskRepository(database, {
      now: () => time,
      createId: () => `task-${++id}`,
    });

    const first = await repository.add('2026-12-29', {
      subject: 'chinese',
      content: '  背诵课文  ',
    });
    time = new Date('2026-12-29T08:05:00.000Z');
    const second = await repository.add('2026-12-29', {
      subject: 'math',
      content: '完成口算',
    });
    await repository.add('2026-12-28', {
      subject: 'english',
      content: '朗读单词',
    });

    expect(first).toMatchObject({
      id: 'task-1',
      content: '背诵课文',
      completed: false,
      completedAt: null,
    });
    expect((await repository.getByDate('2026-12-29')).map((task) => task.id)).toEqual([
      'task-1',
      'task-2',
    ]);

    time = new Date('2026-12-29T09:00:00.000Z');
    const completed = await repository.setCompleted(second.id, true);
    expect(completed.completedAt).toBe(time.toISOString());

    time = new Date('2026-12-29T09:10:00.000Z');
    const updated = await repository.update(second.id, {
      subject: 'other',
      content: '完成口算并检查',
    });
    expect(updated).toMatchObject({
      subject: 'other',
      content: '完成口算并检查',
      completed: true,
      completedAt: '2026-12-29T09:00:00.000Z',
    });

    const undone = await repository.setCompleted(second.id, false);
    expect(undone.completed).toBe(false);
    expect(undone.completedAt).toBeNull();

    await repository.remove(first.id);
    expect((await repository.getByDate('2026-12-29')).map((task) => task.id)).toEqual([
      'task-2',
    ]);
    await expect(repository.remove('missing')).rejects.toBeInstanceOf(TaskNotFoundError);
  });

  it('关闭并重新打开数据库后仍保留作业与完成状态', async () => {
    const name = uniqueName('persistence');
    const firstDatabase = createDatabase(name);
    const firstRepository = new DexieTaskRepository(firstDatabase);
    const created = await firstRepository.add('2026-12-29', {
      subject: 'math',
      content: '完成口算',
    });
    await firstRepository.setCompleted(created.id, true);
    firstDatabase.close();

    const reopenedDatabase = createDatabase(name);
    const reopenedRepository = new DexieTaskRepository(reopenedDatabase);
    const tasks = await reopenedRepository.getByDate('2026-12-29');

    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      id: created.id,
      content: '完成口算',
      completed: true,
    });
  });

  it('Dexie schema 升级后保留已有记录', async () => {
    const name = uniqueName('upgrade');
    const legacyDatabase = createDatabase(name, 1);
    const legacyRepository = new DexieTaskRepository(legacyDatabase);
    const task = await legacyRepository.add('2026-12-28', {
      subject: 'english',
      content: '朗读单词',
    });
    legacyDatabase.close();

    const upgradedDatabase = createDatabase(name, 2);
    const upgradedRepository = new DexieTaskRepository(upgradedDatabase);
    const tasks = await upgradedRepository.getByDate('2026-12-28');

    expect(tasks).toEqual([task]);
    expect(upgradedDatabase.tasks.schema.indexes.map((index) => index.name)).toEqual(
      expect.arrayContaining(['dateKey', '[dateKey+completed]', 'updatedAt']),
    );
  });

  it('按日期倒序返回历史日期并计算每天完成数量', async () => {
    const database = createDatabase(uniqueName('history'));
    let time = new Date('2026-12-27T08:00:00.000Z');
    const repository = new DexieTaskRepository(database, {
      now: () => time,
    });

    const oldTask = await repository.add('2026-12-27', {
      subject: 'chinese',
      content: '背诵古诗',
    });
    await repository.setCompleted(oldTask.id, true);
    time = new Date('2026-12-29T08:00:00.000Z');
    await repository.add('2026-12-29', {
      subject: 'math',
      content: '完成口算',
    });
    await repository.add('2026-12-29', {
      subject: 'other',
      content: '整理书包',
    });
    await repository.add('2026-12-28', {
      subject: 'english',
      content: '朗读单词',
    });

    expect(await repository.getDateKeys()).toEqual([
      '2026-12-29',
      '2026-12-28',
      '2026-12-27',
    ]);
    expect(await repository.getDaySummary('2026-12-27')).toEqual({
      dateKey: '2026-12-27',
      total: 1,
      completed: 1,
      remaining: 0,
      percent: 100,
      state: 'complete',
    });
    expect(await repository.getDaySummary('2026-12-29')).toMatchObject({
      total: 2,
      completed: 0,
      state: 'in-progress',
    });
  });
});

