import { describe, expect, it } from 'vitest';

import { parseHashRoute } from '../../src/app/useHashRoute';

describe('页面哈希路由', () => {
  it('空路径和首页指向今日作业', () => {
    expect(parseHashRoute('')).toEqual({ page: 'today' });
    expect(parseHashRoute('#/')).toEqual({ page: 'today' });
    expect(parseHashRoute('#/unknown')).toEqual({ page: 'today' });
  });

  it('解析历史总览和有效日期详情', () => {
    expect(parseHashRoute('#/history')).toEqual({
      page: 'history',
      dateKey: null,
    });
    expect(parseHashRoute('#/history/2026-12-29/')).toEqual({
      page: 'history',
      dateKey: '2026-12-29',
    });
  });

  it('无效历史日期回退到历史总览', () => {
    expect(parseHashRoute('#/history/2026-02-30')).toEqual({
      page: 'history',
      dateKey: null,
    });
    expect(parseHashRoute('#/history/not-a-date')).toEqual({
      page: 'history',
      dateKey: null,
    });
  });
});

