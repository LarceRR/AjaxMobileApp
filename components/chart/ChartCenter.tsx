import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../Typography';
import { startOfDay } from './dateUtils';
import { SmoothAreaChart } from './SmoothAreaChart';
import { sliceSeries } from './sliceSeries';
import type {
  ChartCenterProps,
  ChartDatum,
  ChartPeriod,
  ChartPoint,
} from './types';
import { useToday } from './useToday';
import { DateRangePicker } from './DateRangePicker';

export function ChartCenter({
  title,
  year,
  daily,
  data,
  getDaily,
  minDate,
  theme,
  color,
  formatValue,
  buildHourly,
}: ChartCenterProps) {
  const today = useToday();
  const stroke = color ?? theme.primary;
  const minimumDate = useMemo(
    () => startOfDay(minDate ?? new Date(year, 0, 1)),
    [minDate, year],
  );
  const [rangeStart, setRangeStart] = useState(() => startOfDay(today));
  const [rangeEnd, setRangeEnd] = useState(() => startOfDay(today));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selection, setSelection] = useState<{
    points: readonly ChartPoint[];
    index: number;
  } | null>(null);

  const chartData = useMemo<readonly ChartDatum[]>(() => {
    if (data) {
      return data.filter(
        (item) =>
          item.date >= rangeStart &&
          item.date <= rangeEnd &&
          item.date <= today,
      );
    }

    const result: ChartDatum[] = [];
    for (
      let dataYear = rangeStart.getFullYear();
      dataYear <= rangeEnd.getFullYear();
      dataYear += 1
    ) {
      const values =
        getDaily
          ? getDaily(dataYear)
          : dataYear === year
            ? daily
            : [];
      values.forEach((value, dayIndex) => {
        const date = new Date(dataYear, 0, 1 + dayIndex);
        if (date >= rangeStart && date <= rangeEnd && date <= today) {
          result.push({ date, value });
        }
      });
    }
    return result;
  }, [daily, data, getDaily, rangeEnd, rangeStart, today, year]);

  const points = useMemo(
    () =>
      sliceSeries({
        period: 'day',
        range: { start: rangeStart, end: rangeEnd },
        today,
        data: chartData,
        buildHourly,
      }),
    [buildHourly, chartData, rangeEnd, rangeStart, today],
  );

  const selectedIndex =
    selection?.points === points
      ? Math.min(selection.index, Math.max(0, points.length - 1))
      : Math.max(0, points.length - 1);
  const selected = points[selectedIndex];
  const displayValue = selected
    ? (formatValue?.(selected.value, 'day') ?? String(selected.value))
    : '—';

  const handleSelectIndex = useCallback(
    (index: number) => setSelection({ points, index }),
    [points],
  );

  const openPicker = () => {
    setPickerOpen(true);
  };

  const rangeLabel = formatRangeLabel(rangeStart, rangeEnd);

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={styles.header}>
        <View>
          <AppText variant="caption" color={theme.textSecondary}>
            {title}
          </AppText>
          <AppText
            variant="metric"
            color={theme.textPrimary}
            numeric
            style={styles.value}
          >
            {displayValue}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Выбрать период. Сейчас выбрано: ${rangeLabel}`}
          hitSlop={8}
          onPress={openPicker}
          style={styles.rangeButton}
        >
          <AppText variant="caption" color={theme.textPrimary} numeric>
            {rangeLabel}
          </AppText>
        </Pressable>
      </View>

      <SmoothAreaChart
        points={points}
        color={stroke}
        selectedIndex={selectedIndex}
        onSelectIndex={handleSelectIndex}
      />

      <DateRangePicker
        key={`${pickerOpen}-${rangeStart.toISOString()}-${rangeEnd.toISOString()}`}
        visible={pickerOpen}
        value={{ start: rangeStart, end: rangeEnd }}
        today={today}
        minimumDate={minimumDate}
        theme={theme}
        onChange={(range) => {
          setSelection(null);
          setRangeStart(range.start);
          setRangeEnd(range.end);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

function isSameSelectionDate(first: Date, second: Date): boolean {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function formatRangeLabel(start: Date, end: Date): string {
  const dayMonth = (date: Date) =>
    new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'short',
    }).format(date);

  if (isSameSelectionDate(start, end)) return dayMonth(start);
  if (start.getFullYear() === end.getFullYear()) {
    if (start.getMonth() === end.getMonth()) {
      return `${start.getDate()}–${end.getDate()} ${new Intl.DateTimeFormat(
        'ru-RU',
        { month: 'short' },
      ).format(end)}`;
    }
    return `${dayMonth(start)}–${dayMonth(end)}`;
  }
  return `${dayMonth(start)} ${start.getFullYear()}–${dayMonth(end)} ${end.getFullYear()}`;
}

export type { ChartCenterProps, ChartPeriod };

const styles = StyleSheet.create({
  card: {
    width: '100%',
    gap: 8,
    paddingTop: 14,
    paddingBottom: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  header: {
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 2,
  },
  value: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '600',
  },
  rangeButton: {
    height: 18,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
});
