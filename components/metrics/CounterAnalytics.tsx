import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { SmoothAreaChart } from '../chart/SmoothAreaChart';
import type { ChartPoint } from '../chart/types';
import { AppText } from '../Typography';
import {
  formatScaledValue,
  getCounterUsagePoints,
  getCounterUsageSamples,
  getCounterUsageTotal,
  type CounterUsageGranularity,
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

const GRANULARITIES: { id: CounterUsageGranularity; label: string }[] = [
  { id: 'day', label: 'День' },
  { id: 'month', label: 'Месяц' },
  { id: 'year', label: 'Год' },
];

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
  const [granularity, setGranularity] = useState<CounterUsageGranularity>('year');
  const [anchor, setAnchor] = useState(() => startOfGranularity(new Date(), 'year'));
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const samples = useMemo(() => getCounterUsageSamples(entries), [entries]);

  const range = useMemo(
    () => getRange(anchor, granularity),
    [anchor, granularity],
  );
  const previousRange = useMemo(
    () => getRange(shiftAnchor(anchor, granularity, -1), granularity),
    [anchor, granularity],
  );
  const chartPoints = useMemo(
    () => getCounterUsagePoints(samples, granularity, range.start, range.end, metric.precision),
    [granularity, metric.precision, range.end, range.start, samples],
  );
  const currentTotal = getCounterUsageTotal(samples, range.start, range.end);
  const previousTotal = getCounterUsageTotal(samples, previousRange.start, previousRange.end);
  const currentLabel = formatGranularityLabel(anchor, granularity);
  const previousLabel = formatGranularityLabel(
    shiftAnchor(anchor, granularity, -1),
    granularity,
  );
  const chartIndex = selectedIndex < 0
    ? Math.max(0, chartPoints.length - 1)
    : Math.min(selectedIndex, Math.max(chartPoints.length - 1, 0));
  const selectedChartPoint = chartPoints[chartIndex];
  const dynamicIndex = selectedDynamicIndex < 0
    ? Math.max(0, dynamicPoints.length - 1)
    : Math.min(selectedDynamicIndex, Math.max(dynamicPoints.length - 1, 0));

  const earliestEntry = entries.reduce<Date | null>((earliest, entry) => {
    const date = new Date(entry.occurredAt);
    if (!Number.isFinite(date.getTime())) return earliest;
    return earliest === null || date < earliest ? date : earliest;
  }, null);
  const canGoBack =
    earliestEntry !== null &&
    previousRange.end >= startOfDay(earliestEntry);
  const canGoForward =
    range.start < startOfGranularity(new Date(), granularity);

  function changeGranularity(next: CounterUsageGranularity) {
    setGranularity(next);
    setAnchor(startOfGranularity(anchor, next));
    setSelectedIndex(-1);
  }

  function shiftPeriod(amount: number) {
    setAnchor(shiftAnchor(anchor, granularity, amount));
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
        </View>
        {selectedChartPoint ? (
          <View style={styles.selectedValue}>
            <AppText variant="label" color={theme.textPrimary} numeric>
              {formatScaledValue(
                Math.round(selectedChartPoint.value * 10 ** metric.precision),
                metric,
              )}
            </AppText>
            <AppText variant="caption" color={theme.textMuted}>{selectedChartPoint.label}</AppText>
          </View>
        ) : null}
      </View>

      <View style={[styles.segmented, { backgroundColor: theme.background }]}>
        {GRANULARITIES.map((option) => {
          const selected = granularity === option.id;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => changeGranularity(option.id)}
              style={[
                styles.segment,
                selected && { backgroundColor: theme.primary },
              ]}
            >
              <AppText
                variant="caption"
                color={selected ? theme.textOnAccent : theme.textSecondary}
                style={styles.segmentText}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.periodSelector}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Предыдущий период"
          accessibilityState={{ disabled: !canGoBack }}
          disabled={!canGoBack}
          hitSlop={8}
          onPress={() => shiftPeriod(-1)}
          style={styles.arrow}
        >
          <ChevronLeft color={canGoBack ? theme.textPrimary : theme.textSubtle} size={20} />
        </Pressable>
        <AppText variant="label" color={theme.textPrimary} style={styles.periodLabel}>
          {currentLabel}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Следующий период"
          accessibilityState={{ disabled: !canGoForward }}
          disabled={!canGoForward}
          hitSlop={8}
          onPress={() => shiftPeriod(1)}
          style={styles.arrow}
        >
          <ChevronRight color={canGoForward ? theme.textPrimary : theme.textSubtle} size={20} />
        </Pressable>
      </View>

      <View style={[styles.comparison, { backgroundColor: theme.background }]}>
        <View style={styles.comparisonColumn}>
          <AppText variant="micro" color={theme.textMuted}>ВЫБРАННЫЙ ПЕРИОД</AppText>
          <AppText variant="cardTitle" color={theme.textPrimary} numeric>
            {currentTotal === null ? 'Нет данных' : formatScaledValue(currentTotal, metric)}
          </AppText>
          <AppText variant="caption" color={theme.textMuted}>{currentLabel}</AppText>
        </View>
        <View style={[styles.comparisonDivider, { backgroundColor: theme.border }]} />
        <View style={styles.comparisonColumn}>
          <AppText variant="micro" color={theme.textMuted}>ПРЕДЫДУЩИЙ</AppText>
          <AppText variant="cardTitle" color={theme.textPrimary} numeric>
            {previousTotal === null ? 'Нет данных' : formatScaledValue(previousTotal, metric)}
          </AppText>
          <AppText variant="caption" color={theme.textMuted}>{previousLabel}</AppText>
        </View>
      </View>

      {currentTotal !== null && previousTotal !== null ? (
        <ComparisonText
          current={currentTotal}
          previous={previousTotal}
          metric={metric}
          theme={theme}
        />
      ) : (
        <AppText variant="caption" color={theme.textMuted} style={styles.comparisonHint}>
          Для сравнения нужны показания в обоих периодах.
        </AppText>
      )}

      <SmoothAreaChart
        points={chartPoints}
        color={color}
        selectedIndex={chartIndex}
        onSelectIndex={setSelectedIndex}
        onInteractionChange={onInteractionChange}
      />
      <AppText variant="micro" color={theme.textMuted} style={styles.note}>
        Расход считается между соседними показаниями. Разница относится к календарному месяцу даты нового показания; период учёта счётчика на группировку не влияет.
      </AppText>
      </View>
      )}
    </View>
  );
}

function ComparisonText({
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
  segmented: {
    flexDirection: 'row',
    borderRadius: 11,
    padding: 3,
  },
  segment: {
    flex: 1,
    minHeight: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  segmentText: {
    textAlign: 'center',
  },
  periodSelector: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  arrow: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodLabel: {
    flex: 1,
    textAlign: 'center',
    textTransform: 'capitalize',
  },
  comparison: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 14,
    padding: 12,
    gap: 12,
  },
  comparisonColumn: {
    flex: 1,
    gap: 4,
  },
  comparisonDivider: {
    width: StyleSheet.hairlineWidth,
  },
  comparisonHint: {
    marginTop: -4,
  },
  note: {
    lineHeight: 16,
  },
});
