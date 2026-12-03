import type { Metric, MetricEntry, MetricReason } from './types';

export type CounterUsageSample = {
  start: Date;
  end: Date;
  valueScaled: number;
};

export type CounterUsageGranularity = 'readings' | 'day' | 'month' | 'year';

export type CounterUsagePoint = {
  value: number;
  label: string;
  estimated?: boolean;
};

const DAY_MS = 86_400_000;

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
    const current = entriesByPeriod.get(entry.periodId) ?? [];
    current.push(entry);
    entriesByPeriod.set(entry.periodId, current);
  }

  const samples: CounterUsageSample[] = [];

  for (const periodEntries of entriesByPeriod.values()) {
    const sorted = [...periodEntries].sort(
      (first, second) =>
        first.occurredAt.localeCompare(second.occurredAt) ||
        first.createdAt.localeCompare(second.createdAt),
    );

    let previous: MetricEntry | null = null;
    for (const entry of sorted) {
      if (entry.kind === 'opening') {
        previous = entry;
        continue;
      }

      if (!previous) {
        previous = entry;
        continue;
      }

      const start = new Date(previous.occurredAt);
      const end = new Date(entry.occurredAt);
      const delta = entry.valueScaled - previous.valueScaled;
      previous = entry;

      if (
        Number.isFinite(start.getTime()) &&
        Number.isFinite(end.getTime()) &&
        end.getTime() >= start.getTime() &&
        delta >= 0
      ) {
        samples.push({ start, end, valueScaled: delta });
      }
    }
  }

  return samples.sort(
    (first, second) =>
      first.end.getTime() - second.end.getTime() ||
      first.start.getTime() - second.start.getTime(),
  );
}

export function getCounterUsageGranularity(
  start: Date,
  end: Date,
): CounterUsageGranularity {
  const firstDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const lastDay = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  const dayCount = Math.max(1, Math.floor((lastDay - firstDay) / DAY_MS) + 1);

  if (dayCount <= 1) return 'readings';
  if (dayCount <= 120) return 'day';
  if (dayCount <= 1_095) return 'month';
  return 'year';
}

export function getCounterUsagePoints(
  samples: readonly CounterUsageSample[],
  granularity: CounterUsageGranularity,
  start: Date,
  end: Date,
  precision: number,
): CounterUsagePoint[] {
  const rangeStart = startOfLocalDay(start).getTime();
  const rangeEnd = addLocalDays(startOfLocalDay(end), 1).getTime();
  const scale = 10 ** precision;

  if (granularity === 'readings') {
    return samples
      .filter((sample) => {
        const sampleTime = sample.end.getTime();
        return sampleTime >= rangeStart && sampleTime < rangeEnd;
      })
      .map((sample) => ({
        value: sample.valueScaled / scale,
        label: new Intl.DateTimeFormat('ru-RU', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }).format(sample.end),
        estimated: false,
      }));
  }

  const buckets = new Map<string, {
    date: Date;
    valueScaled: number;
    estimated: boolean;
  }>();

  for (const sample of samples) {
    const sampleStart = sample.start.getTime();
    const sampleEnd = sample.end.getTime();
    if (sampleEnd <= rangeStart || sampleStart >= rangeEnd) continue;

    const duration = sampleEnd - sampleStart;
    if (duration <= 0) {
      const bucketDate = bucketStart(sample.end, granularity);
      if (sampleEnd >= rangeStart && sampleEnd < rangeEnd) {
        const key = bucketDate.toISOString();
        const bucket = buckets.get(key) ?? {
          date: bucketDate,
          valueScaled: 0,
          estimated: false,
        };
        bucket.valueScaled += sample.valueScaled;
        buckets.set(key, bucket);
      }
      continue;
    }

    const overlapStart = Math.max(sampleStart, rangeStart);
    const overlapEnd = Math.min(sampleEnd, rangeEnd);
    if (overlapEnd <= overlapStart) continue;

    const segments: { date: Date; start: number; end: number }[] = [];
    const firstBucket = bucketStart(new Date(overlapStart), granularity);
    let cursor = firstBucket;

    while (cursor.getTime() < overlapEnd) {
      const next = nextBucket(cursor, granularity);
      const partStart = Math.max(overlapStart, cursor.getTime());
      const partEnd = Math.min(overlapEnd, next.getTime());
      if (partEnd > partStart) segments.push({ date: cursor, start: partStart, end: partEnd });
      cursor = next;
    }

    const overlapDuration = overlapEnd - overlapStart;
    const targetScaledTotal = Math.round(sample.valueScaled * (overlapDuration / duration));
    const allocations = segments.map((segment) => {
      const exact = sample.valueScaled * ((segment.end - segment.start) / duration);
      return { ...segment, amount: Math.floor(exact), fraction: exact - Math.floor(exact) };
    });
    let remainder = targetScaledTotal - allocations.reduce((sum, segment) => sum + segment.amount, 0);
    const remainderOrder = [...allocations.keys()].sort(
      (first, second) => allocations[second].fraction - allocations[first].fraction,
    );
    for (let index = 0; index < remainder && index < remainderOrder.length; index += 1) {
      allocations[remainderOrder[index]].amount += 1;
    }

    const firstBucketDate = segments[0]?.date;
    const lastBucketDate = segments[segments.length - 1]?.date;
    const intervalCrossesBuckets = !!firstBucketDate
      && !!lastBucketDate
      && firstBucketDate.getTime() !== lastBucketDate.getTime();
    const rangeCutsInterval = sampleStart < rangeStart || sampleEnd > rangeEnd;

    for (const segment of allocations) {
      const key = segment.date.toISOString();
      const bucket = buckets.get(key) ?? {
        date: segment.date,
        valueScaled: 0,
        estimated: false,
      };
      bucket.valueScaled += segment.amount;
      bucket.estimated ||= intervalCrossesBuckets || rangeCutsInterval;
      buckets.set(key, bucket);
    }
    }
  }

  const ordered = [...buckets.values()].sort(
    (first, second) => first.date.getTime() - second.date.getTime(),
  );
  const spansMultipleYears = start.getFullYear() !== end.getFullYear();

  return ordered.map((bucket) => ({
    value: Math.round(bucket.valueScaled) / scale,
    label: formatUsageBucketLabel(bucket.date, granularity, spansMultipleYears),
    estimated: bucket.estimated,
  }));
}

function bucketStart(date: Date, granularity: Exclude<CounterUsageGranularity, 'readings'>) {
  if (granularity === 'year') return new Date(date.getFullYear(), 0, 1);
  if (granularity === 'month') return new Date(date.getFullYear(), date.getMonth(), 1);
  return startOfLocalDay(date);
}

function nextBucket(
  date: Date,
  granularity: Exclude<CounterUsageGranularity, 'readings'>,
) {
  if (granularity === 'year') return new Date(date.getFullYear() + 1, 0, 1);
  if (granularity === 'month') return new Date(date.getFullYear(), date.getMonth() + 1, 1);
  return addLocalDays(date, 1);
}

function addLocalDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function formatUsageBucketLabel(
  date: Date,
  granularity: Exclude<CounterUsageGranularity, 'readings'>,
  includeYear: boolean,
) {
  if (granularity === 'year') return String(date.getFullYear());
  if (granularity === 'month') {
    return new Intl.DateTimeFormat('ru-RU', includeYear
      ? { month: 'short', year: '2-digit' }
      : { month: 'long' }).format(date);
  }
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
