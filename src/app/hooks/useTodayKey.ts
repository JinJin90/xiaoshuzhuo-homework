import { useEffect, useState } from 'react';

import {
  millisecondsUntilNextDay,
  systemDateService,
  type DateService,
} from '../../domain/date';

export function useTodayKey(dateService: DateService = systemDateService): string {
  const [todayKey, setTodayKey] = useState(() => dateService.todayKey());

  useEffect(() => {
    let midnightTimer: number | undefined;

    const refresh = () => {
      setTodayKey(dateService.todayKey());
    };

    const scheduleMidnightRefresh = () => {
      refresh();
      midnightTimer = window.setTimeout(() => {
        scheduleMidnightRefresh();
      }, millisecondsUntilNextDay(dateService.now()));
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        return;
      }

      window.clearTimeout(midnightTimer);
      scheduleMidnightRefresh();
    };

    scheduleMidnightRefresh();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearTimeout(midnightTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [dateService]);

  return todayKey;
}

