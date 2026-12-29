import type { DateService } from '../../src/domain/date';
import { toDateKey } from '../../src/domain/date';

export function createFixedDateService(date: Date): DateService {
  return {
    now: () => new Date(date),
    todayKey: () => toDateKey(date),
  };
}

