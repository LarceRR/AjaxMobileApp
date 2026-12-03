import type { Metric, MetricEntry, MetricReason } from './types';

export type CounterUsageSample = {
  date: Date;
  valueScaled: number;
};

export type CounterUsageGranularity = 'day' | 'month' | 'year';

export function formatScaledValue(value: number | null | undefined, metric: Pick<Metric, 'precision' | 'unit' | 'mode'>) {
  if (value === null || value === undefined) return 'Нет данных';
  const amount = value / 10 ** metric.precision;
  const formatted = amount.toLocaleString('ru-RU', {
    minimumFractionDigits: metric.precision,
    maximumFractionDigits: metric.precision,
  });

  if (metric.unit === '₽' || metric.unit.toLowerCase() === 'руб') return `${formatted} ₽`;
  return metric.unit ? `${formatted} ${metric.unit}` : formatted;
}

export function formatDate(value: string | null | undefined, options?: Intl.DateTimeFormatOptions) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ru-RU', options ?? {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatRelativeDate(value: string | null | undefined) {
  if (!value) return 'Пока нет записей';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Дата не указана';
  const today = new Date();
  const isToday = date.toDateString() === today.toDateString();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (isToday) return `Сегодня, ${formatDate(value, { hour: '2-digit', minute: '2-digit' })}`;
  if (date.toDateString() === yesterday.toDateString()) return 'Вчера';
  return formatDate(value, { day: 'numeric', month: 'short' });
}

export function getModeLabel(mode: Metric['mode']) {
  if (mode === 'counter') return 'Счётчик';
  if (mode === 'event') return 'Журнал';
  return 'Измерение';
}

export function getReasonLabel(reason: MetricReason) {
  switch (reason) {
    case 'initial': return 'Первоначальный учёт';
    case 'relocation': return 'Переезд';
    case 'meter_replacement': return 'Замена счётчика';
    case 'reset': return 'Сброс отсчёта';
    default: return 'Изменение учёта';
  }
}

export function getLatestCounterDelta(entries: MetricEntry[]) {
  const relevant = [...entries]
    .filter((entry) => entry.kind !== 'closing')
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.createdAt.localeCompare(b.createdAt));
  if (relevant.length < 2) return null;
  const previous = relevant[relevant.length - 2];
  const latest = relevant[relevant.length - 1];
  return latest.valueScaled - previous.valueScaled;
}

export function getCounterUsageSamples(
  entries: readonly MetricEntry[],
): CounterUsageSample[] {
  const entriesByPeriod = new Map<string, MetricEntry[]>();
  for (const entry of entries) {
    const periodEntries = entriesByPeriod.get(entry.periodId) ?? [];
    periodEntries.push(entry);
    entriesByPeriod.set(entry.periodId, periodEntries);
  }

  const samples: CounterUsageSample[] = [];
  for (const periodEntries of entriesByPeriod.values()) {
    periodEntries.sort(
      (first, second) =>
        first.occurredAt.localeCompare(second.occurredAt) ||
        first.createdAt.localeCompare(second.createdAt),
    );

    let previous: MetricEntry | undefined;
    for (const entry of periodEntries) {
      if (!previous || entry.kind === 'opening') {
        previous = entry;
        continue;
      }

      const date = new Date(entry.occurredAt);
      const delta = entry.valueScaled - previous.valueScaled;
      previous = entry;
      if (Number.isFinite(date.getTime()) && delta >= 0) {
        samples.push({ date, valueScaled: delta });
      }
    }
  }

  return samples.sort((first, second) => first.date.getTime() - second.date.getTime());
}

export function getCounterUsageTotal(
  samples: readonly CounterUsageSample[],
  start: Date,
  end: Date,
): number | null {
  const startTime = startOfLocalDay(start).getTime();
  const endTime = startOfLocalDay(end).getTime();
  let total = 0;
  let hasSamples = false;

  for (const sample of samples) {
    const sampleDay = startOfLocalDay(sample.date).getTime();
    if (sampleDay < startTime || sampleDay > endTime) continue;
    total += sample.valueScaled;
    hasSamples = true;
  }

  return hasSamples ? total : null;
}

export function getCounterUsagePoints(
  samples: readonly CounterUsageSample[],
  granularity: CounterUsageGranularity,
  start: Date,
  end: Date,
  precision: number,
): { value: number; label: string }[] {
  const startTime = startOfLocalDay(start).getTime();
  const endTime = startOfLocalDay(end).getTime();
  const grouped = new Map<string, { date: Date; valueScaled: number }>();

  for (const sample of samples) {
    const sampleDay = startOfLocalDay(sample.date).getTime();
    if (sampleDay < startTime || sampleDay > endTime) continue;

    const date = sample.date;
    const key =
      granularity === 'year'
        ? `${date.getFullYear()}-${date.getMonth()}`
        : granularity === 'month'
          ? `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
          : `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}-${date.getHours()}`;
    const group = grouped.get(key);
    if (group) {
      group.valueScaled += sample.valueScaled;
    } else {
      grouped.set(key, { date, valueScaled: sample.valueScaled });
    }
  }

  return [...grouped.values()].map(({ date, valueScaled }) => ({
    value: valueScaled / 10 ** precision,
    label:
      granularity === 'year'
        ? new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(date)
        : granularity === 'month'
          ? String(date.getDate())
          : new Intl.DateTimeFormat('ru-RU', {
              hour: '2-digit',
              minute: '2-digit',
            }).format(date),
  }));
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
