import { describe, expect, it } from 'vitest';

import {
  formatCompletedTime,
  formatDateHeading,
  formatHistoryDate,
  formatHistoryDateFull,
  millisecondsUntilNextDay,
  parseDateKey,
  toDateKey,
} from '../../src/domain/date';

describe('本地日期服务', () => {
  it('使用设备本地日历生成日期键', () => {
    const localMidnight = new Date(2026, 11, 29, 0, 5, 0);

    expect(toDateKey(localMidnight)).toBe('2026-12-29');
  });

  it('解析日期键并按中文格式展示', () => {
    expect(parseDateKey('2026-12-29')).toEqual(new Date(2026, 11, 29));
    expect(formatDateHeading('2026-12-29')).toBe('12月29日 · 星期二');
  });

  it('历史日期优先显示今天和昨天', () => {
    expect(formatHistoryDate('2026-12-29', '2026-12-29')).toBe('今天');
    expect(formatHistoryDate('2026-12-28', '2026-12-29')).toBe('昨天');
    expect(formatHistoryDate('2026-12-26', '2026-12-29')).toBe('12月26日 · 星期六');
    expect(formatHistoryDateFull('2026-12-26')).toBe(
      '2026年12月26日 · 星期六',
    );
  });

  it('把完成时间转换为设备本地时分', () => {
    const completedAt = new Date(2026, 11, 29, 18, 8, 0).toISOString();

    expect(formatCompletedTime(completedAt)).toBe('18:08');
  });

  it('计算距离下一个本地午夜的毫秒数', () => {
    const now = new Date(2026, 11, 29, 23, 59, 59, 500);

    expect(millisecondsUntilNextDay(now)).toBe(500);
  });

  it('拒绝不存在的日期键', () => {
    expect(() => parseDateKey('2026-02-30')).toThrow('无效的日期键');
    expect(() => parseDateKey('29-12-2026')).toThrow('无效的日期键');
  });
});

