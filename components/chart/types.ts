import type { ThemeColors } from '../../theme/colors';

export type ChartPeriod = 'day' | 'week' | 'month' | 'year';

export type ChartPoint = {
  value: number;
  label: string;
  estimated?: boolean;
};

export type ChartDatum = {
  date: Date;
  value: number;
};

export type ChartCenterProps = {
  title: string;
  year: number;
  daily: readonly number[];
  data?: readonly ChartDatum[];
  getDaily?: (year: number) => readonly number[];
  minDate?: Date;
  theme: ThemeColors;
  color?: string;
  formatValue?: (value: number, period: ChartPeriod) => string;
  buildHourly?: (dayIndex: number, dailyValue: number) => readonly number[];
};
