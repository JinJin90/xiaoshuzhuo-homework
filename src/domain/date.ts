import { differenceInCalendarDays, format } from 'date-fns';
import { zhCN } from 'date-fns/locale';

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function parseDateKey(dateKey: string): Date {
  const match = DATE_KEY_PATTERN.exec(dateKey);

  if (!match) {
    throw new Error(`无效的日期键：${dateKey}`);
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error(`无效的日期键：${dateKey}`);
  }

  return date;
}

export function formatDateHeading(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${format(date, 'M月d日')} · ${format(date, 'EEEE', { locale: zhCN })}`;
}

export function formatHistoryDate(dateKey: string, todayKey: string): string {
  const distance = differenceInCalendarDays(
    parseDateKey(todayKey),
    parseDateKey(dateKey),
  );

  if (distance === 0) {
    return '今天';
  }

  if (distance === 1) {
    return '昨天';
  }

  const date = parseDateKey(dateKey);
  return `${format(date, 'M月d日')} · ${format(date, 'EEEE', { locale: zhCN })}`;
}

export function formatHistoryDateFull(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${format(date, 'yyyy年M月d日')} · ${format(date, 'EEEE', { locale: zhCN })}`;
}

export function formatCompletedTime(isoTime: string): string {
  const date = new Date(isoTime);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return format(date, 'HH:mm');
}

export function millisecondsUntilNextDay(now: Date): number {
  const nextDay = new Date(now);
  nextDay.setHours(24, 0, 0, 0);
  return Math.max(1, nextDay.getTime() - now.getTime());
}

export interface DateService {
  now(): Date;
  todayKey(): string;
}

export const systemDateService: DateService = {
  now: () => new Date(),
  todayKey: () => toDateKey(new Date()),
};

