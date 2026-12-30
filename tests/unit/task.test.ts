import { describe, expect, it } from 'vitest';

import {
  PRIORITY_LABELS,
  PRIORITY_VALUES,
  SUBJECT_LABELS,
  SUBJECT_VALUES,
  createTask,
  getEncouragement,
  getTaskProgress,
  getTaskStatus,
  groupTasksByDate,
  mergeTasksByPriority,
  requestTaskRevision,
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
    priority: 'medium',
    position: 0,
    completed: false,
    completedAt: null,
    needsRevision: false,
    revisionCount: 0,
    revisionRequestedAt: null,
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

  it('提供三个优先级及其中文名称', () => {
    expect(PRIORITY_VALUES).toEqual(['high', 'medium', 'low']);
    expect(PRIORITY_LABELS).toEqual({
      high: '优先',
      medium: '普通',
      low: '稍后',
    });
  });

  it('校验必填内容并去除首尾空白', () => {
    expect(
      validateTaskInput({
        subject: 'chinese',
        content: '  背诵课文  ',
        priority: 'high',
      }),
    ).toEqual({
      ok: true,
      data: { subject: 'chinese', content: '背诵课文', priority: 'high' },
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

  it('拒绝不在预设范围内的优先级', () => {
    expect(
      validateTaskInput({
        subject: 'chinese',
        content: '背诵课文',
        priority: 'urgent',
      }),
    ).toEqual({
      ok: false,
      errors: { priority: '请选择优先级' },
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
      priority: 'medium',
      position: 0,
      completed: false,
      completedAt: null,
      needsRevision: false,
      revisionCount: 0,
      revisionRequestedAt: null,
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
      { subject: 'other', content: '  阅读二十分钟  ', priority: 'high' },
      now,
    );

    expect(updated).toMatchObject({
      id: task.id,
      dateKey: task.dateKey,
      subject: 'other',
      content: '阅读二十分钟',
      priority: 'high',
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
    expect(undone.needsRevision).toBe(false);
    expect(undone.updatedAt).toBe(undoneAt.toISOString());
  });

  it('将已完成作业标记为待订正，订正完成后保留订正次数', () => {
    const firstCompletedAt = new Date('2026-12-29T12:30:00.000Z');
    const revisionAt = new Date('2026-12-29T13:00:00.000Z');
    const revisedAt = new Date('2026-12-29T13:20:00.000Z');
    const completed = setTaskCompleted(makeTask(), true, firstCompletedAt);

    const needsRevision = requestTaskRevision(completed, revisionAt);
    expect(needsRevision).toMatchObject({
      completed: false,
      completedAt: null,
      needsRevision: true,
      revisionCount: 1,
      revisionRequestedAt: revisionAt.toISOString(),
    });
    expect(getTaskStatus(needsRevision)).toBe('needs-revision');

    const corrected = setTaskCompleted(needsRevision, true, revisedAt);
    expect(corrected).toMatchObject({
      completed: true,
      completedAt: revisedAt.toISOString(),
      needsRevision: false,
      revisionCount: 1,
      revisionRequestedAt: null,
    });
    expect(getTaskStatus(corrected)).toBe('completed');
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

  it('按日期倒序分组，并在每天内按手动位置排列', () => {
    const grouped = groupTasksByDate([
      makeTask({
        id: 'newer',
        dateKey: '2026-12-29',
        position: 1,
        createdAt: '2026-12-29T09:00:00.000Z',
      }),
      makeTask({
        id: 'older',
        dateKey: '2026-12-29',
        position: 0,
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

  it('新增作业按优先级插入建议位置并重新计算位置', () => {
    const existing = [
      makeTask({ id: 'high', priority: 'high', position: 0 }),
      makeTask({ id: 'normal', priority: 'medium', position: 1 }),
      makeTask({ id: 'later', priority: 'low', position: 2 }),
    ];
    const merged = mergeTasksByPriority(existing, [
      makeTask({ id: 'new-normal', priority: 'medium', position: 0 }),
      makeTask({ id: 'new-high', priority: 'high', position: 0 }),
    ]);

    expect(merged.map((task) => task.id)).toEqual([
      'high',
      'new-high',
      'normal',
      'new-normal',
      'later',
    ]);
    expect(merged.map((task) => task.position)).toEqual([0, 1, 2, 3, 4]);
  });
});

