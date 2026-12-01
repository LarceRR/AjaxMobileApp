import type { Metric, MetricEntry, MetricReason } from './types';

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
