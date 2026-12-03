import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '../Typography';
import type { ThemeColors } from '../../theme/colors';
import { startOfDay } from './dateUtils';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const;

export type DateRange = {
  start: Date;
  end: Date;
};

export type DateRangePreset = DateRange & {
  id: string;
  label: string;
};

type DateRangePickerProps = {
  visible: boolean;
  value: DateRange;
  today: Date;
  minimumDate: Date;
  maximumDate?: Date;
  presets?: readonly DateRangePreset[];
  theme: ThemeColors;
  onChange: (range: DateRange, presetId?: string) => void;
  onClose: () => void;
};

export function DateRangePicker({
  visible,
  value,
  today,
  minimumDate,
  maximumDate,
  presets = [],
  theme,
  onChange,
  onClose,
}: DateRangePickerProps) {
  const [month, setMonth] = useState(
    () => new Date(value.end.getFullYear(), value.end.getMonth(), 1),
  );
  const [temporaryStart, setTemporaryStart] = useState(() =>
    startOfDay(value.start),
  );
  const [temporaryEnd, setTemporaryEnd] = useState(() =>
    startOfDay(value.end),
  );

  const selectDate = (date: Date) => {
    if (date < temporaryStart) {
      setTemporaryStart(date);
      setTemporaryEnd(date);
      return;
    }

    if (
      isSameDay(date, temporaryStart) &&
      isSameDay(temporaryStart, temporaryEnd)
    ) {
      setTemporaryStart(date);
      setTemporaryEnd(date);
      return;
    }

    setTemporaryEnd(date);
  };

  const normalizedMaximum = startOfDay(maximumDate ?? today);
  const normalizedMinimum = startOfDay(minimumDate);

  const applyPreset = (preset: DateRangePreset) => {
    const start = startOfDay(preset.start);
    const end = startOfDay(preset.end);
    setTemporaryStart(start);
    setTemporaryEnd(end);
    setMonth(new Date(end.getFullYear(), end.getMonth(), 1));
    onChange({ start, end }, preset.id);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.picker,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Предыдущий месяц"
              hitSlop={8}
              disabled={
                month.getFullYear() === normalizedMinimum.getFullYear() &&
                month.getMonth() === normalizedMinimum.getMonth()
              }
              onPress={() =>
                setMonth(
                  new Date(month.getFullYear(), month.getMonth() - 1, 1),
                )
              }
            >
              <AppText variant="body" color={theme.textPrimary}>‹</AppText>
            </Pressable>
            <AppText variant="caption" color={theme.textPrimary} numeric>
              {new Intl.DateTimeFormat('ru-RU', {
                month: 'long',
                year: 'numeric',
              }).format(month)}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Следующий месяц"
              hitSlop={8}
              disabled={
                month.getFullYear() === normalizedMaximum.getFullYear() &&
                month.getMonth() === normalizedMaximum.getMonth()
              }
              onPress={() =>
                setMonth(
                  new Date(month.getFullYear(), month.getMonth() + 1, 1),
                )
              }
            >
              <AppText variant="body" color={theme.textPrimary}>›</AppText>
            </Pressable>
          </View>

          {presets.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetList}
            >
              {presets.map((preset) => {
                const selected = isSameDay(value.start, preset.start)
                  && isSameDay(value.end, preset.end);
                return (
                  <Pressable
                    key={preset.id}
                    accessibilityRole="button"
                    accessibilityLabel={preset.label}
                    accessibilityState={{ selected }}
                    onPress={() => applyPreset(preset)}
                    style={[
                      styles.presetButton,
                      {
                        backgroundColor: selected ? theme.surfaceAccent : theme.surface,
                        borderColor: selected ? theme.borderAccent : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={theme.textPrimary}>
                      {preset.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <View style={styles.weekdays}>
            {WEEKDAYS.map((weekday) => (
              <AppText
                key={weekday}
                variant="micro"
                color={theme.textSecondary}
                style={styles.weekday}
              >
                {weekday}
              </AppText>
            ))}
          </View>

          <CalendarGrid
            month={month}
            maximumDate={normalizedMaximum}
            minimumDate={normalizedMinimum}
            temporaryStart={temporaryStart}
            temporaryEnd={temporaryEnd}
            theme={theme}
            onSelect={selectDate}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Применить выбранный диапазон"
            onPress={() => {
              const end =
                temporaryEnd < temporaryStart
                  ? temporaryStart
                  : temporaryEnd;
              onChange({ start: temporaryStart, end });
              onClose();
            }}
            style={[
              styles.applyButton,
              { backgroundColor: theme.surfaceAccent },
            ]}
          >
            <AppText
              variant="caption"
              color={theme.textOnAccent}
              style={styles.applyText}
            >
              Применить
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function CalendarGrid({
  month,
  maximumDate,
  minimumDate,
  temporaryStart,
  temporaryEnd,
  theme,
  onSelect,
}: {
  month: Date;
  maximumDate: Date;
  minimumDate: Date;
  temporaryStart: Date;
  temporaryEnd: Date;
  theme: ThemeColors;
  onSelect: (date: Date) => void;
}) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - mondayOffset);
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return startOfDay(date);
  });

  return (
    <View style={styles.calendarGrid}>
      {days.map((date) => {
        const outside = date.getMonth() !== month.getMonth();
        const disabled = date > maximumDate || date < minimumDate;
        const selected = date >= temporaryStart && date <= temporaryEnd;
        const isStart = isSameDay(date, temporaryStart);
        const isEnd = isSameDay(date, temporaryEnd);
        const isMiddle = selected && !isStart && !isEnd;
        const isSingle = isStart && isEnd;

        const rangeStyle = isMiddle
          ? styles.rangeMiddle
          : isSingle
            ? styles.rangeSingle
            : isStart
              ? styles.rangeStart
              : isEnd
                ? styles.rangeEnd
                : null;

        return (
          <Pressable
            key={date.toISOString()}
            accessibilityRole="button"
            accessibilityLabel={new Intl.DateTimeFormat('ru-RU', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }).format(date)}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onSelect(date)}
            style={[
              styles.day,
              selected && isMiddle
                ? { backgroundColor: `${theme.surfaceAccent}66` }
                : selected
                  ? { backgroundColor: theme.surfaceAccent }
                  : null,
              rangeStyle,
              selected && { borderColor: theme.borderAccent },
            ]}
          >
            <AppText
              variant="micro"
              color={
                disabled
                  ? theme.textSubtle
                  : selected
                    ? theme.textOnAccent
                    : outside
                      ? theme.textSubtle
                      : theme.textPrimary
              }
              numeric
              style={styles.dayText}
            >
              {date.getDate()}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function isSameDay(first: Date, second: Date): boolean {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    padding: 12,
  },
  picker: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  presetList: {
    flexDirection: 'row',
    gap: 7,
    paddingBottom: 11,
  },
  presetButton: {
    minHeight: 32,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekdays: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  day: {
    width: `${100 / 7}%`,
    height: 30,
    marginVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 0,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rangeMiddle: {
    borderLeftWidth: 0,
    borderRightWidth: 0,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderRadius: 0,
  },
  rangeStart: {
    borderLeftWidth: 1,
    borderRightWidth: 0,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
  },
  rangeEnd: {
    borderLeftWidth: 0,
    borderRightWidth: 1,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
  },
  rangeSingle: {
    borderWidth: 1,
    borderRadius: 16,
  },
  dayText: {
    textAlign: 'center',
  },
  applyButton: {
    height: 44,
    marginTop: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    textAlign: 'center',
  },
});
