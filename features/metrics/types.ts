export type MetricMode = 'counter' | 'event' | 'measurement';

export type MetricReason =
  | 'initial'
  | 'relocation'
  | 'meter_replacement'
  | 'reset'
  | 'other';

export type MetricEntryKind = 'opening' | 'regular' | 'closing';
export type MetricDirection = 'expense' | 'income';

export type Metric = {
  id: string;
  name: string;
  mode: MetricMode;
  categoryId: string;
  unit: string;
  precision: number;
  icon: string;
  color: string;
  aggregation: 'sum' | 'latest' | 'average' | 'min' | 'max';
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
};

export type MetricSummary = Metric & {
  activePeriodId: string | null;
  activePeriodTitle: string | null;
  activePeriodStartedAt: string | null;
  activeLocationLabel: string | null;
  activeMeterSerialNumber: string | null;
  latestValueScaled: number | null;
  latestEntryAt: string | null;
  periodCount: number;
  entryCount: number;
};

export type MetricPeriod = {
  id: string;
  metricId: string;
  title: string;
  reason: MetricReason;
  status: 'active' | 'closed';
  startedAt: string;
  endedAt: string | null;
  locationLabel: string | null;
  meterSerialNumber: string | null;
  transitionGroupId: string | null;
  note: string | null;
};

export type MetricEntry = {
  id: string;
  metricId: string;
  periodId: string;
  valueScaled: number;
  occurredAt: string;
  note: string | null;
  categoryId: string | null;
  direction: MetricDirection | null;
  kind: MetricEntryKind;
  createdAt: string;
  updatedAt: string;
};

export type MetricEventSummary = {
  expenses: number;
  income: number;
  balance: number;
  count: number;
  categories: { name: string; value: number }[];
};

export type MetricDetails = {
  metric: MetricSummary;
  periods: MetricPeriod[];
  entries: MetricEntry[];
  eventStats: MetricEventSummary | null;
};

export type CreateMetricInput = {
  name: string;
  mode: MetricMode;
  categoryId: string;
  unit: string;
  precision: number;
  icon: string;
  color: string;
  initialValue?: string;
  startAt?: string;
  locationLabel?: string;
  meterSerialNumber?: string;
};

export type CreateEntryInput = {
  metricId: string;
  value: string;
  occurredAt?: string;
  note?: string;
  categoryId?: string;
  direction?: MetricDirection;
};

export type StartNewPeriodInput = {
  metricId: string;
  reason: Exclude<MetricReason, 'initial'>;
  startedAt?: string;
  locationLabel?: string;
  meterSerialNumber?: string;
  openingValue?: string;
  closingValue?: string;
  note?: string;
};

export type StartGroupPeriodInput = {
  metricIds: string[];
  reason: 'relocation';
  startedAt?: string;
  locationLabel: string;
  closingValues?: Record<string, string>;
  openingValues?: Record<string, string>;
  meterSerialNumbers?: Record<string, string>;
  note?: string;
};
