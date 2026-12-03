import { useMemo, useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { SmoothAreaChart } from '../chart/SmoothAreaChart';
import type { ChartPoint } from '../chart/types';
import { DateRangePicker, type DateRange, type DateRangePreset } from '../chart/DateRangePicker';
import { AppText } from '../Typography';
import {
  formatScaledValue,
  getCounterUsageGranularity,
  getCounterUsagePoints,
  getCounterUsageSamples,
} from '../../features/metrics/metricsUtils';
import type { Metric, MetricEntry } from '../../features/metrics/types';
import type { ThemeColors } from '../../theme/colors';

type Props = {
  metric: Metric;
  entries: readonly MetricEntry[];
  dynamicPoints: readonly ChartPoint[];
  theme: ThemeColors;
  color: string;
  onInteractionChange?: (active: boolean) => void;
};

export function CounterAnalytics({
  metric,
  entries,
  dynamicPoints,
  theme,
  color,
  onInteractionChange,
}: Props) {
  const [chartType, setChartType] = useState<'dynamic' | 'difference'>('difference');
  const [selectedDynamicIndex, setSelectedDynamicIndex] = useState(-1);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [selectedRange, setSelectedRange] = useState<DateRange | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const samples = useMemo(() => getCounterUsageSamples(entries), [entries]);
  const today = useMemo(() => startOfDay(new Date()), []);

  const dateBounds = useMemo(() => {
    let earliest = today;
    let latest = today;
    for (const entry of entries) {
      const date = new Date(entry.occurredAt);
      if (!Number.isFinite(date.getTime())) continue;
      if (date < earliest) earliest = date;
      if (date > latest) latest = date;
    }
    return {
      minimumDate: startOfDay(earliest),
      maximumDate: startOfDay(latest),
    };
  }, [entries, today]);

  const range = selectedRange ?? {
    start: dateBounds.minimumDate,
    end: dateBounds.maximumDate,
  };
  const presets = useMemo(
    () => buildDateRangePresets(dateBounds.minimumDate, dateBounds.maximumDate),
    [dateBounds.maximumDate, dateBounds.minimumDate],
  );
  const granularity = getCounterUsageGranularity(range.start, range.end);
  const chartPoints = useMemo(
    () => getCounterUsagePoints(samples, granularity, range.start, range.end, metric.precision),
    [granularity, metric.precision, range.end, range.start, samples],
  );
  const chartIndex = selectedIndex < 0
    ? Math.max(0, chartPoints.length - 1)
    : Math.min(selectedIndex, Math.max(chartPoints.length - 1, 0));
  const selectedChartPoint = chartPoints[chartIndex];
  const dynamicIndex = selectedDynamicIndex < 0
    ? Math.max(0, dynamicPoints.length - 1)
    : Math.min(selectedDynamicIndex, Math.max(dynamicPoints.length - 1, 0));
  const rangeLabel = formatDateRangeLabel(
    range.start,
    range.end,
    dateBounds.minimumDate,
    dateBounds.maximumDate,
  );

  function applyRange(nextRange: DateRange) {
    setSelectedRange({
      start: startOfDay(nextRange.start),
      end: startOfDay(nextRange.end),
    });
    setSelectedIndex(-1);
  }

  return (
    <View style={styles.container}>
      <View style={[styles.modeSegmented, { backgroundColor: theme.surfaceAccent }]}>
        {([
          { id: 'dynamic', label: 'Динамика' },
          { id: 'difference', label: 'Разница' },
        ] as const).map((option) => {
          const selected = chartType === option.id;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setChartType(option.id)}
              style={[
                styles.modeSegment,
                selected && { backgroundColor: theme.surface },
              ]}
            >
              <AppText
                variant="label"
                color={selected ? theme.textPrimary : theme.textMuted}
                style={styles.segmentText}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {chartType === 'dynamic' ? (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.header}>
            <View style={styles.heading}>
              <AppText variant="sectionTitle" color={theme.textPrimary}>Динамика</AppText>
              <AppText variant="caption" color={theme.textMuted}>Накопительные показания текущего периода</AppText>
            </View>
            {dynamicPoints.length ? (
              <View style={styles.selectedValue}>
                <AppText variant="label" color={theme.textPrimary} numeric>
                  {formatScaledValue(
                    Math.round(
                      dynamicPoints[
                        dynamicIndex
                      ].value * 10 ** metric.precision,
                    ),
                    metric,
                  )}
                </AppText>
                <AppText variant="caption" color={theme.textMuted}>
                  {dynamicPoints[dynamicIndex].label}
                </AppText>
              </View>
            ) : null}
          </View>
          <SmoothAreaChart
            points={dynamicPoints}
            color={color}
            selectedIndex={dynamicIndex}
            onSelectIndex={setSelectedDynamicIndex}
            onInteractionChange={onInteractionChange}
          />
          <AppText variant="micro" color={theme.textMuted} style={styles.note}>
            График показывает само показание счётчика, поэтому линия обычно растёт.
          </AppText>
        </View>
      ) : (
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <AppText variant="sectionTitle" color={theme.textPrimary}>Разница</AppText>
          <AppText variant="caption" color={theme.textMuted}>Расход между показаниями счётчика</AppText>
          {selectedChartPoint ? (
            <AppText variant="caption" color={theme.textPrimary} numeric>
              {selectedChartPoint.estimated ? '≈ ' : ''}
              {formatScaledValue(
                Math.round(selectedChartPoint.value * 10 ** metric.precision),
                metric,
              )}
              {' · '}
              {selectedChartPoint.label}
            </AppText>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Выбрать диапазон дат: ${rangeLabel}`}
          onPress={() => setPickerOpen(true)}
          style={[styles.rangeButton, { backgroundColor: theme.surfaceAccent }]}
        >
          <CalendarDays size={15} color={theme.textSecondary} />
          <AppText variant="caption" color={theme.textPrimary} numberOfLines={1}>
            {rangeLabel}
          </AppText>
          <ChevronDown size={14} color={theme.textSecondary} />
        </Pressable>
      </View>

      <SmoothAreaChart
        points={chartPoints}
        color={color}
        selectedIndex={chartIndex}
        onSelectIndex={setSelectedIndex}
        onInteractionChange={onInteractionChange}
      />
      {chartPoints.some((point) => point.estimated) ? (
        <AppText variant="micro" color={theme.textMuted} style={styles.note}>
          Значения с ≈ распределены по времени между замерами.
        </AppText>
      ) : null}
      </View>
      )}
      <DateRangePicker
        key={`${pickerOpen}-${range.start.toISOString()}-${range.end.toISOString()}`}
        visible={pickerOpen}
        value={range}
        today={today}
        minimumDate={dateBounds.minimumDate}
        maximumDate={dateBounds.maximumDate}
        presets={presets}
        theme={theme}
        onChange={applyRange}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

function buildDateRangePresets(minimumDate: Date, maximumDate: Date): DateRangePreset[] {
  const presets: DateRangePreset[] = [];
  const addPreset = (id: string, label: string, start: Date, end: Date) => {
    const normalizedStart = startOfDay(start);
    const normalizedEnd = startOfDay(end);
    if (normalizedEnd < minimumDate || normalizedStart > maximumDate) return;
    presets.push({
      id,
      label,
      start: normalizedStart < minimumDate ? minimumDate : normalizedStart,
      end: normalizedEnd > maximumDate ? maximumDate : normalizedEnd,
    });
  };

  for (const days of [7, 30, 90]) {
    const start = new Date(maximumDate);
    start.setDate(start.getDate() - (days - 1));
    addPreset(`last-${days}`, `${days} дней`, start, maximumDate);
  }

  const currentYearStart = new Date(maximumDate.getFullYear(), 0, 1);
  addPreset('this-year', 'Этот год', currentYearStart, maximumDate);

  for (let year = maximumDate.getFullYear() - 1; year >= minimumDate.getFullYear(); year -= 1) {
    addPreset(
      `year-${year}`,
      String(year),
      new Date(year, 0, 1),
      new Date(year, 11, 31),
    );
  }

  addPreset('all-time', 'Всё время', minimumDate, maximumDate);
  return presets;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatDateRangeLabel(start: Date, end: Date, minimum: Date, maximum: Date) {
  if (isSameDay(start, minimum) && isSameDay(end, maximum)) return 'Всё время';

  if (
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === 0 &&
    start.getDate() === 1 &&
    end.getMonth() === 11 &&
    end.getDate() === 31
  ) {
    return String(start.getFullYear());
  }

  const dayMonth = (date: Date) => new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
  }).format(date);

  if (isSameDay(start, end)) return dayMonth(start);
  if (start.getFullYear() === end.getFullYear()) {
    if (start.getMonth() === end.getMonth()) {
      return `${start.getDate()}–${end.getDate()} ${new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(end)}`;
    }
    return `${dayMonth(start)}–${dayMonth(end)}`;
  }
  return `${dayMonth(start)} ${start.getFullYear()} – ${dayMonth(end)} ${end.getFullYear()}`;
}

function isSameDay(first: Date, second: Date) {
  return first.getFullYear() === second.getFullYear()
    && first.getMonth() === second.getMonth()
    && first.getDate() === second.getDate();
}

const styles = StyleSheet.create({
  current,
  previous,
  metric,
  theme,
}: {
  current: number;
  previous: number;
  metric: Metric;
  theme: ThemeColors;
}) {
  const difference = current - previous;
  if (difference === 0) {
    return (
      <AppText variant="caption" color={theme.textMuted} style={styles.comparisonHint}>
        Без изменений по сравнению с предыдущим периодом
      </AppText>
    );
  }
  if (previous === 0) {
    return (
      <AppText variant="caption" color={theme.warn} style={styles.comparisonHint}>
        В предыдущем периоде расхода не зафиксировано
      </AppText>
    );
  }

  const percentage = Math.round((Math.abs(difference) / previous) * 100);
  const increased = difference > 0;
  return (
    <AppText
      variant="caption"
      color={increased ? theme.error : theme.success}
      style={styles.comparisonHint}
    >
      {increased ? 'Больше' : 'Меньше'} на {formatScaledValue(Math.abs(difference), metric)} ({percentage}%)
    </AppText>
  );
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfGranularity(date: Date, granularity: CounterUsageGranularity) {
  if (granularity === 'year') return new Date(date.getFullYear(), 0, 1);
  if (granularity === 'month') return new Date(date.getFullYear(), date.getMonth(), 1);
  return startOfDay(date);
}

function getRange(anchor: Date, granularity: CounterUsageGranularity) {
  const start = startOfGranularity(anchor, granularity);
  let end: Date;
  if (granularity === 'year') {
    end = new Date(anchor.getFullYear(), 11, 31);
  } else if (granularity === 'month') {
    end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  } else {
    end = start;
  }

  const today = startOfDay(new Date());
  if (end > today) end = today;
  return { start, end };
}

function shiftAnchor(
  anchor: Date,
  granularity: CounterUsageGranularity,
  amount: number,
) {
  if (granularity === 'year') {
    return new Date(anchor.getFullYear() + amount, 0, 1);
  }
  if (granularity === 'month') {
    return new Date(anchor.getFullYear(), anchor.getMonth() + amount, 1);
  }
  const result = startOfDay(anchor);
  result.setDate(result.getDate() + amount);
  return result;
}

function formatGranularityLabel(
  date: Date,
  granularity: CounterUsageGranularity,
) {
  if (granularity === 'year') return String(date.getFullYear());
  if (granularity === 'month') {
    return new Intl.DateTimeFormat('ru-RU', {
      month: 'long',
      year: 'numeric',
    }).format(date);
  }
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  modeSegmented: {
    flexDirection: 'row',
    borderRadius: 13,
    padding: 4,
  },
  modeSegment: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 15,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  heading: {
    flex: 1,
    gap: 3,
  },
  selectedValue: {
    alignItems: 'flex-end',
    gap: 3,
  },
  rangeButton: {
    maxWidth: '46%',
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 11,
  },
  note: {
    lineHeight: 16,
  },
});
