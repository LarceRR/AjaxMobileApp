import type { ChartPeriod } from './types';

export type ChartRange = {
  start: Date;
  end: Date;
  label: string;
};

export const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

export function isSameDay(first: Date, second: Date): boolean {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

export function addDays(date: Date, amount: number): Date {
  const result = startOfDay(date);
  result.setDate(result.getDate() + amount);
  return result;
}

export function addPeriod(date: Date, period: ChartPeriod, amount: number): Date {
  const result = startOfDay(date);
  if (period === 'day') return addDays(result, amount);
  if (period === 'week') return addDays(result, amount * 7);
  if (period === 'month') {
    result.setDate(1);
    result.setMonth(result.getMonth() + amount);
    return result;
  }
  result.setMonth(0, 1);
  result.setFullYear(result.getFullYear() + amount);
  return result;
}

const formatDate = (date: Date) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(date);

export function getRange(
  period: ChartPeriod,
  anchor: Date,
  today: Date,
  minDate?: Date,
): ChartRange {
  const todayStart = startOfDay(today);
  const minStart = minDate ? startOfDay(minDate) : undefined;
  let start = startOfDay(anchor);
  let end = startOfDay(anchor);

  if (period === 'week') {
    start = addDays(anchor, -6);
    end = anchor;
  } else if (period === 'month') {
    start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  } else if (period === 'year') {
    start = new Date(anchor.getFullYear(), 0, 1);
    end = new Date(anchor.getFullYear(), 11, 31);
  }

  if (end > todayStart) end = todayStart;
  if (start > todayStart) start = todayStart;
  if (minStart) {
    if (start < minStart) start = minStart;
    if (end < minStart) end = minStart;
  }
  if (end < start) end = start;

  let label: string;
  if (period === 'day') {
    if (isSameDay(start, todayStart)) label = 'Сегодня';
    else if (isSameDay(start, addDays(todayStart, -1))) label = 'Вчера';
    else label = formatDate(start);
  } else if (period === 'week') {
    label =
      start.getMonth() === end.getMonth()
        ? `${start.getDate()}–${end.getDate()} ${formatMonth(end)}`
        : `${formatDate(start)}–${formatDate(end)}`;
  } else if (period === 'month') {
    label = new Intl.DateTimeFormat('ru-RU', {
      month: 'long',
      year: 'numeric',
    }).format(start);
  } else {
    label = String(start.getFullYear());
  }

  return { start, end, label };
}

const formatMonth = (date: Date) =>
  new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(date);

export function clampAnchor(
  anchor: Date,
  period: ChartPeriod,
  today: Date,
  minDate: Date,
): Date {
  let result = startOfDay(anchor);
  const todayStart = startOfDay(today);
  const minStart = startOfDay(minDate);
  if (result > todayStart) result = todayStart;
  if (result < minStart) result = minStart;

  if (period === 'month') result = new Date(result.getFullYear(), result.getMonth(), 1);
  if (period === 'year') result = new Date(result.getFullYear(), 0, 1);
  return result;
}
