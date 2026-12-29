import { describe, expect, it } from 'vitest';

import {
  SUBJECT_LABELS,
  SUBJECT_VALUES,
  createTask,
  getEncouragement,
  getTaskProgress,
  groupTasksByDate,
  setTaskCompleted,
  updateTask,
  validateTaskInput,
  type Task,
} from '../../src/domain/task';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    dateKey: '2026-12-29',
    subject: 'math',
    content: '完成口算练习',
    completed: false,
    completedAt: null,
    createdAt: '2026-12-29T08:00:00.000Z',
    updatedAt: '2026-12-29T08:00:00.000Z',
    ...overrides,
  };
}

describe('作业领域规则', () => {
  it('提供四个预设科目及其中文名称', () => {
    expect(SUBJECT_VALUES).toEqual(['chinese', 'math', 'english', 'other']);
    expect(SUBJECT_LABELS).toEqual({
      chinese: '语文',
      math: '数学',
      english: '英语',
      other: '其他',
    });
  });

  it('校验必填内容并去除首尾空白', () => {
    expect(validateTaskInput({ subject: 'chinese', content: '  背诵课文  ' })).toEqual({
      ok: true,
      data: { subject: 'chinese', content: '背诵课文' },
    });
    expect(validateTaskInput({ subject: 'chinese', content: '   ' })).toEqual({
      ok: false,
      errors: { content: '请输入作业内容' },
    });
  });

  it('拒绝不在预设范围内的科目', () => {
    expect(validateTaskInput({ subject: 'science', content: '观察植物' })).toEqual({
      ok: false,
      errors: { subject: '请选择科目' },
    });
  });

  it('创建未完成的新作业并记录创建时间', () => {
    const now = new Date('2026-12-29T09:10:00.000Z');
    const task = createTask({
      dateKey: '2026-12-29',
      draft: { subject: 'english', content: '  朗读单词  ' },
      now,
      id: 'fixed-id',
    });

    expect(task).toEqual({
      id: 'fixed-id',
      dateKey: '2026-12-29',
      subject: 'english',
      content: '朗读单词',
      completed: false,
      completedAt: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
  });

  it('修改内容时保留完成状态和完成时间', () => {
    const task = makeTask({
      completed: true,
      completedAt: '2026-12-29T10:00:00.000Z',
    });
    const now = new Date('2026-12-29T11:00:00.000Z');
    const updated = updateTask(
      task,
      { subject: 'other', content: '  阅读二十分钟  ' },
      now,
    );

    expect(updated).toMatchObject({
      id: task.id,
      dateKey: task.dateKey,
      subject: 'other',
      content: '阅读二十分钟',
      completed: true,
      completedAt: task.completedAt,
      createdAt: task.createdAt,
      updatedAt: now.toISOString(),
    });
  });

  it('完成打卡写入完成时间，撤销时清空', () => {
    const task = makeTask();
    const completedAt = new Date('2026-12-29T12:30:00.000Z');
    const completed = setTaskCompleted(task, true, completedAt);

    expect(completed.completed).toBe(true);
    expect(completed.completedAt).toBe(completedAt.toISOString());
    expect(completed.updatedAt).toBe(completedAt.toISOString());

    const undoneAt = new Date('2026-12-29T12:31:00.000Z');
    const undone = setTaskCompleted(completed, false, undoneAt);

    expect(undone.completed).toBe(false);
    expect(undone.completedAt).toBeNull();
    expect(undone.updatedAt).toBe(undoneAt.toISOString());
  });

  it('计算空状态、部分完成和全部完成的进度', () => {
    expect(getTaskProgress([])).toEqual({
      total: 0,
      completed: 0,
      remaining: 0,
      percent: 0,
      state: 'empty',
    });

    const partial = getTaskProgress([
      makeTask({ id: 'a', completed: true }),
      makeTask({ id: 'b' }),
      makeTask({ id: 'c' }),
    ]);

    expect(partial).toEqual({
      total: 3,
      completed: 1,
      remaining: 2,
      percent: 33,
      state: 'in-progress',
    });

    const complete = getTaskProgress([
      makeTask({ id: 'a', completed: true }),
      makeTask({ id: 'b', completed: true }),
    ]);

    expect(complete).toMatchObject({ percent: 100, state: 'complete' });
  });

  it('根据进度返回对应的鼓励语', () => {
    expect(getEncouragement(getTaskProgress([]))).toContain('添加第一项作业');
    expect(
      getEncouragement(getTaskProgress([makeTask({ completed: true })])),
    ).toBe('今天的作业全部完成，太棒了！');
    expect(
      getEncouragement(getTaskProgress([makeTask(), makeTask({ id: 'b' })])),
    ).toBe('第一项完成后，进度就会动起来。');
  });

  it('按日期倒序分组，并在每天内按创建时间正序排列', () => {
    const grouped = groupTasksByDate([
      makeTask({
        id: 'newer',
        dateKey: '2026-12-29',
        createdAt: '2026-12-29T09:00:00.000Z',
      }),
      makeTask({
        id: 'older',
        dateKey: '2026-12-29',
        createdAt: '2026-12-29T08:00:00.000Z',
      }),
      makeTask({
        id: 'previous-day',
        dateKey: '2026-12-28',
        createdAt: '2026-12-28T08:00:00.000Z',
      }),
    ]);

    expect(grouped.map((day) => day.dateKey)).toEqual([
      '2026-12-29',
      '2026-12-28',
    ]);
    expect(grouped[0].tasks.map((task) => task.id)).toEqual(['older', 'newer']);
  });
});

