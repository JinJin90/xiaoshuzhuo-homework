import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useTodayKey } from '../../src/app/hooks/useTodayKey';
import { toDateKey, type DateService } from '../../src/domain/date';

afterEach(() => {
  vi.useRealTimers();
});

describe('今日日期订阅', () => {
  it('跨过本地午夜后自动切换日期', () => {
    vi.useFakeTimers();
    let now = new Date(2026, 11, 29, 23, 59, 59, 500);
    const dateService: DateService = {
      now: () => new Date(now),
      todayKey: () => toDateKey(now),
    };
    const { result, unmount } = renderHook(() => useTodayKey(dateService));

    expect(result.current).toBe('2026-12-29');

    now = new Date(2026, 11, 30, 0, 0, 0, 50);
    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(result.current).toBe('2026-12-30');
    unmount();
  });

  it('从后台回到前台时立即重新读取日期', () => {
    let now = new Date(2026, 11, 29, 22, 0, 0);
    const dateService: DateService = {
      now: () => new Date(now),
      todayKey: () => toDateKey(now),
    };
    const { result, unmount } = renderHook(() => useTodayKey(dateService));

    expect(result.current).toBe('2026-12-29');

    now = new Date(2026, 11, 30, 8, 0, 0);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current).toBe('2026-12-30');
    unmount();
  });
});

