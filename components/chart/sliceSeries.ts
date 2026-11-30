import { isSameDay, startOfDay } from './dateUtils';
import type { ChartDatum, ChartPeriod, ChartPoint } from './types';

const padHour = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

export function sliceSeries({
  period,
  range,
  today,
  data,
  buildHourly,
}: {
  period: ChartPeriod;
  range: { start: Date; end: Date };
  today: Date;
  data: readonly ChartDatum[];
  buildHourly?: (dayIndex: number, dailyValue: number) => readonly number[];
}): ChartPoint[] {
  const start = startOfDay(range.start);
  const end = startOfDay(range.end);
  const todayStart = startOfDay(today);

  if (end > todayStart) return [];

  if (period === 'day') {
    if (!isSameDay(start, end)) {
      return data
        .filter((item) => {
          const date = startOfDay(item.date);
          return date >= start && date <= end && date <= todayStart;
        })
        .map((item) => ({
          value: item.value,
          label: new Intl.DateTimeFormat('ru-RU', {
            day: 'numeric',
            month: 'short',
          }).format(item.date),
        }));
    }

    const datum = data.find((item) => isSameDay(item.date, start));
    if (!datum) return [];
    const dayIndex = Math.floor(
      (start.getTime() - new Date(start.getFullYear(), 0, 1).getTime()) /
        86_400_000,
    );
    const hours = buildHourly?.(dayIndex, datum.value) ?? defaultHourly(datum.value);
    const visibleHourCount = isSameDay(start, todayStart)
      ? new Date().getHours() + 1
      : 24;

    return hours.slice(0, visibleHourCount).map((value, hour) => ({
      value,
      label: padHour(hour),
    }));
  }

  return data
    .filter((item) => {
      const date = startOfDay(item.date);
      return date >= start && date <= end && date <= todayStart;
    })
    .map((item) => ({
      value: item.value,
      label:
        period === 'year'
          ? new Intl.DateTimeFormat('ru-RU', {
              day: 'numeric',
              month: 'short',
            }).format(item.date)
          : period === 'month'
            ? String(item.date.getDate())
            : new Intl.DateTimeFormat('ru-RU', {
                day: 'numeric',
                month: 'short',
              }).format(item.date),
    }));
}

function defaultHourly(dailyValue: number): number[] {
  return Array.from({ length: 24 }, (_, hour) => {
    const wave = Math.sin(((hour - 6) / 24) * Math.PI * 2);
    return dailyValue + wave * dailyValue * 0.06;
  });
}
