import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  Check,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react-native';
import { SmoothAreaChart } from '../chart/SmoothAreaChart';
import type { ChartPoint } from '../chart/types';
import { CounterAnalytics } from './CounterAnalytics';
import { themes, type ThemeColors } from '../../theme/colors';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '../Typography';
import {
  archiveMetric,
  createMetricEntry,
  deleteMetric,
  deleteMetricEntry,
  getMetricDetails,
  startNewMetricPeriod,
  updateMetric,
  updateMetricEntry,
} from '../../features/metrics/metricsRepository';
import {
  formatDate,
  formatScaledValue,
  getLatestCounterDelta,
  getReasonLabel,
} from '../../features/metrics/metricsUtils';
import type {
  MetricDetails,
  MetricDirection,
  MetricEntry,
  MetricReason,
} from '../../features/metrics/types';
import { getMetricIcon, getMetricTint } from '../../features/metrics/metricAppearance';
import { useAuth } from '../../features/auth/AuthProvider';
import { useMetricsSync } from '../../features/metrics/MetricsSyncProvider';

function formatDelta(value: number, precision: number, unit: string) {
  const formatted = (value / 10 ** precision).toLocaleString('ru-RU', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
  return unit === '₽' ? `${formatted} ₽` : `${formatted} ${unit}`;
}

function formatEntryPlaceholder(valueScaled: number, precision: number) {
  return (valueScaled / 10 ** precision).toLocaleString('ru-RU', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

function formatDateInput(date: Date) {
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${date.getFullYear()}`;
}

function parseDateInput(value: string, original?: Date): string | null {
  const trimmed = value.trim();
  let year: number;
  let month: number;
  let day: number;

  const dotMatch = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(trimmed);
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (dotMatch) {
    day = Number(dotMatch[1]);
    month = Number(dotMatch[2]);
    year = Number(dotMatch[3]);
  } else if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    return null;
  }

  const base = original && !Number.isNaN(original.getTime()) ? original : new Date();
  const result = new Date(year, month - 1, day, base.getHours(), base.getMinutes(), base.getSeconds(), 0);
  if (
    result.getFullYear() !== year ||
    result.getMonth() !== month - 1 ||
    result.getDate() !== day
  ) {
    return null;
  }
  return result.toISOString();
}

export function MetricDetailsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { user } = useAuth();
  const { syncNow } = useMetricsSync();
  const userId = user?.id ?? '';
  const { metricId } = useLocalSearchParams<{ metricId: string }>();
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const [details, setDetails] = useState<MetricDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [selectedTrendIndex, setSelectedTrendIndex] = useState(-1);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const [openEntryId, setOpenEntryId] = useState<string | null>(null);
  const [selectedHistoryPeriodId, setSelectedHistoryPeriodId] = useState<string | null>(null);
  const [periodHistoryOpen, setPeriodHistoryOpen] = useState(false);
  const [historyVisibleCount, setHistoryVisibleCount] = useState(30);
  const [chartInteracting, setChartInteracting] = useState(false);
  const [editingEntry, setEditingEntry] = useState<MetricEntry | null>(null);
  const [metricEditOpen, setMetricEditOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (!metricId || !userId) return;
    setLoading(true);
    setError(null);
    try {
      setDetails(await getMetricDetails(db, userId, String(metricId)));
      setSelectedTrendIndex(-1);
      setOpenEntryId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить показатель.');
    } finally {
      setLoading(false);
    }
  }, [db, metricId, userId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const metric = details?.metric;
  const activePeriod = details?.periods.find((period) => period.status === 'active') ?? null;
  const currentEntries = useMemo(
    () => details?.entries.filter((entry) => entry.periodId === metric?.activePeriodId) ?? [],
    [details?.entries, metric?.activePeriodId],
  );
  const currentValue = currentEntries[0]?.valueScaled ?? null;
  const counterDelta = metric?.mode === 'counter'
    ? getLatestCounterDelta(currentEntries)
    : null;

  const eventTotals = details?.eventStats ?? null;

  const measurementAverage = useMemo(() => {
    if (!metric || metric.mode !== 'measurement' || currentEntries.length === 0) return null;
    const sum = currentEntries.reduce((total, entry) => total + entry.valueScaled, 0);
    return Math.round(sum / currentEntries.length);
  }, [currentEntries, metric]);

  const trendPoints = useMemo<ChartPoint[]>(() => {
    if (!metric || metric.mode === 'event') return [];
    return [...currentEntries]
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.createdAt.localeCompare(b.createdAt))
      .map((entry) => ({
        value: entry.valueScaled / 10 ** metric.precision,
        label: formatDate(entry.occurredAt, { day: 'numeric', month: 'short' }),
      }));
  }, [currentEntries, metric]);

  const trendIndex = selectedTrendIndex < 0
    ? Math.max(0, trendPoints.length - 1)
    : Math.min(selectedTrendIndex, Math.max(0, trendPoints.length - 1));
  const selectedTrend = trendPoints[trendIndex];
  const historyEntries = useMemo(() => {
    const entries = details?.entries ?? [];
    return selectedHistoryPeriodId
      ? entries.filter((entry) => entry.periodId === selectedHistoryPeriodId)
      : entries;
  }, [details?.entries, selectedHistoryPeriodId]);
  const visibleHistoryEntries = historyEntries.slice(0, historyVisibleCount);

  useEffect(() => {
    setHistoryVisibleCount(30);
  }, [selectedHistoryPeriodId]);

  const removeEntry = useCallback(async (entryId: string) => {
    if (!metric?.id || !userId) return;
    setDeletingEntryId(entryId);
    setOpenEntryId(null);
    try {
      await deleteMetricEntry(db, userId, metric.id, entryId);
      void syncNow();
      await refresh();
    } catch (err) {
      Alert.alert(
        'Не удалось удалить запись',
        err instanceof Error ? err.message : 'Попробуй ещё раз.',
      );
    } finally {
      setDeletingEntryId(null);
    }
  }, [db, metric?.id, refresh, syncNow, userId]);

  const confirmDeleteEntry = (entry: MetricEntry) => {
    const message = entry.kind === 'opening'
      ? 'Это начальное значение периода. После удаления оно исчезнет из истории периода.'
      : entry.kind === 'closing'
        ? 'Это финальное показание завершённого периода. После удаления период останется завершённым, но финальное значение будет пустым.'
        : 'Запись будет удалена из истории. Это действие нельзя отменить.';

    Alert.alert('Удалить запись?', message, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => { void removeEntry(entry.id); },
      },
    ]);
  };

  const showMetricActions = () => {
    if (!metric) return;
    Alert.alert(
      'Показатель',
      metric.archivedAt ? 'Это показатель находится в архиве.' : 'Выберите действие.',
      [
        { text: 'Отмена', style: 'cancel' },
        ...(!metric.archivedAt ? [
          { text: 'Новый период', onPress: () => setPeriodOpen(true) },
          { text: 'Изменить', onPress: () => setMetricEditOpen(true) },
          { text: 'В архив', onPress: () => { void archiveCurrentMetric(); } },
        ] : []),
        { text: 'Удалить показатель', style: 'destructive', onPress: confirmDeleteMetric },
      ],
    );
  };

  const archiveCurrentMetric = async () => {
    if (!userId || !metric) return;
    try {
      await archiveMetric(db, userId, metric.id);
      void syncNow();
      await refresh();
    } catch (caught) {
      Alert.alert('Не удалось архивировать показатель', caught instanceof Error ? caught.message : 'Попробуйте ещё раз.');
    }
  };

  const confirmDeleteMetric = () => {
    if (!metric) return;
    Alert.alert(
      'Удалить показатель?',
      'Показатель, все периоды и все записи будут удалены без возможности восстановления.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => { void removeMetric(); },
        },
      ],
    );
  };

  const removeMetric = async () => {
    if (!userId || !metric) return;
    try {
      await deleteMetric(db, userId, metric.id);
      void syncNow();
      router.back();
    } catch (caught) {
      Alert.alert('Не удалось удалить показатель', caught instanceof Error ? caught.message : 'Попробуйте ещё раз.');
    }
  };



  if (loading) {
    const loadingContent = (
      <View style={[styles.centerState, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.primary} />
        <AppText variant="caption" color={theme.textMuted}>Загружаем историю…</AppText>
      </View>
    );
    return (
      <>
        <Stack.Screen options={{ title: 'Показатель', headerLargeTitleEnabled: false }} />
        {Platform.OS === 'ios' ? loadingContent : (
          <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
            {loadingContent}
          </SafeAreaView>
        )}
      </>
    );
  }

  if (error || !details || !metric) {
    const errorContent = (
      <View style={[styles.centerState, { backgroundColor: theme.background }]}>
        <AppText variant="bodySmall" color={theme.error}>{error ?? 'Показатель не найден.'}</AppText>
        <Pressable onPress={() => router.replace('/metrics')} style={[styles.secondaryButton, { backgroundColor: theme.surface }]}>
          <AppText variant="label" color={theme.textPrimary}>К показателям</AppText>
        </Pressable>
      </View>
    );
    return (
      <>
        <Stack.Screen options={{ title: 'Показатель', headerLargeTitleEnabled: false }} />
        {Platform.OS === 'ios' ? errorContent : (
          <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
            {errorContent}
          </SafeAreaView>
        )}
      </>
    );
  }

  const MetricIcon = getMetricIcon(metric.icon);
  const tint = getMetricTint(metric.color, theme);
  const isEvent = metric.mode === 'event';

  const scrollContent = (
      <ScrollView
        style={[styles.screen, { backgroundColor: theme.background }]}
        contentInsetAdjustmentBehavior={Platform.OS === 'ios' ? 'automatic' : 'never'}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.heroCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.heroTop}>
            <View style={[styles.largeIcon, { backgroundColor: theme.surfaceAccent }]}>
              <MetricIcon color={tint} size={25} strokeWidth={2} />
            </View>
            <View style={styles.heroMeta}>
              <AppText variant="caption" color={theme.textMuted}>
                {metric.mode === 'event'
                  ? 'РАСХОДЫ ЗА МЕСЯЦ'
                  : metric.mode === 'counter'
                    ? 'ПОСЛЕДНЕЕ ПОКАЗАНИЕ'
                    : 'ПОСЛЕДНЕЕ ЗНАЧЕНИЕ'}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {metric.latestEntryAt ? `Обновлено ${formatDate(metric.latestEntryAt)}` : 'Пока нет записей'}
              </AppText>
            </View>
          </View>
          <AppText variant="metricLarge" color={theme.textPrimary} numeric style={styles.heroValue}>
            {metric.mode === 'event'
              ? formatScaledValue(eventTotals?.expenses ?? 0, metric)
              : formatScaledValue(currentValue, metric)}
          </AppText>

          <View style={[styles.heroDivider, { backgroundColor: theme.border }]} />

          {metric.mode === 'counter' ? (
            <View style={styles.statRow}>
              <View style={styles.statBlock}>
                <AppText variant="caption" color={theme.textMuted}>Расход с прошлого замера</AppText>
                <AppText variant="cardTitle" color={counterDelta === null ? theme.textSecondary : counterDelta < 0 ? theme.error : tint} numeric>
                  {counterDelta === null ? '—' : formatDelta(counterDelta, metric.precision, metric.unit)}
                </AppText>
              </View>
              <View style={styles.statBlock}>
                <AppText variant="caption" color={theme.textMuted}>Записей в периоде</AppText>
                <AppText variant="cardTitle" color={theme.textPrimary} numeric>{currentEntries.length}</AppText>
              </View>
            </View>
          ) : metric.mode === 'event' ? (
            <View style={styles.statRow}>
              <View style={styles.statBlock}>
                <AppText variant="caption" color={theme.textMuted}>Доходы за месяц</AppText>
                <AppText variant="cardTitle" color={theme.success} numeric>
                  {formatDelta(eventTotals?.income ?? 0, metric.precision, metric.unit)}
                </AppText>
              </View>
              <View style={styles.statBlock}>
                <AppText variant="caption" color={theme.textMuted}>Операций за месяц</AppText>
                <AppText variant="cardTitle" color={theme.textPrimary} numeric>{eventTotals?.count ?? 0}</AppText>
              </View>
            </View>
          ) : (
            <View style={styles.statRow}>
              <View style={styles.statBlock}>
                <AppText variant="caption" color={theme.textMuted}>Среднее за период</AppText>
                <AppText variant="cardTitle" color={theme.textPrimary} numeric>
                  {measurementAverage === null ? '—' : formatScaledValue(measurementAverage, metric)}
                </AppText>
              </View>
              <View style={styles.statBlock}>
                <AppText variant="caption" color={theme.textMuted}>Замеров в периоде</AppText>
                <AppText variant="cardTitle" color={theme.textPrimary} numeric>{currentEntries.length}</AppText>
              </View>
            </View>
          )}
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => setEntryOpen(true)}
            style={[styles.actionButton, { backgroundColor: theme.primary }]}
          >
            <Plus color={theme.textOnAccent} size={18} />
            <AppText variant="label" color={theme.textOnAccent}>
              {isEvent ? 'Добавить запись' : metric.mode === 'counter' ? 'Внести показание' : 'Добавить замер'}
            </AppText>
          </Pressable>
        </View>

        {metric.mode === 'counter' ? (
          <CounterAnalytics
            metric={metric}
            entries={details.entries}
            dynamicPoints={trendPoints}
            theme={theme}
            color={tint}
            onInteractionChange={setChartInteracting}
          />
        ) : trendPoints.length >= 2 && selectedTrend ? (
          <View style={[styles.trendCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleBlock}>
                <AppText variant="sectionTitle" color={theme.textPrimary}>Динамика</AppText>
                <AppText variant="caption" color={theme.textMuted}>Значения текущего периода</AppText>
              </View>
              <View style={styles.trendValue}>
                <AppText variant="label" color={theme.textPrimary} numeric>
                  {formatScaledValue(Math.round(selectedTrend.value * 10 ** metric.precision), metric)}
                </AppText>
                <AppText variant="caption" color={theme.textMuted}>{selectedTrend.label}</AppText>
              </View>
            </View>
            <SmoothAreaChart
              points={trendPoints}
              color={tint}
              selectedIndex={trendIndex}
              onSelectIndex={setSelectedTrendIndex}
              onInteractionChange={setChartInteracting}
            />
            <View style={styles.trendFoot}>
              <AppText variant="micro" color={theme.textMuted}>НАЧАЛО</AppText>
              <AppText variant="micro" color={theme.textMuted}>ПОСЛЕДНЯЯ ЗАПИСЬ</AppText>
            </View>
          </View>
        ) : null}

        {metric.mode === 'event' && eventTotals && eventTotals.categories.length > 0 ? (
          <View style={[styles.categoryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.sectionTitleBlock}>
              <AppText variant="sectionTitle" color={theme.textPrimary}>Расходы по категориям</AppText>
              <AppText variant="caption" color={theme.textMuted}>Текущий календарный месяц</AppText>
            </View>
            {eventTotals.categories.map((category) => {
              const maxValue = Math.max(1, eventTotals.categories[0]?.value ?? 1);
              const ratio = Math.max(3, (category.value / maxValue) * 100);
              return (
                <View key={category.name} style={styles.categoryRow}>
                  <View style={styles.categoryHeading}>
                    <AppText variant="label" color={theme.textPrimary}>{category.name}</AppText>
                    <AppText variant="caption" color={theme.textSecondary} numeric>
                      {formatScaledValue(category.value, metric)}
                    </AppText>
                  </View>
                  <View style={[styles.categoryTrack, { backgroundColor: theme.surfaceAccent }]}>
                    <View style={[styles.categoryFill, { width: `${ratio}%`, backgroundColor: tint }]} />
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={styles.section}>
          <Pressable
            style={styles.historyToggle}
            onPress={() => setPeriodHistoryOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: periodHistoryOpen }}
          >
            <View style={styles.sectionTitleBlock}>
              <AppText variant="sectionTitle" color={theme.textPrimary}>История учёта</AppText>
              <AppText variant="caption" color={theme.textMuted}>
                {details.periods.length} {details.periods.length === 1 ? 'этап' : 'этапа'}
              </AppText>
            </View>
            {periodHistoryOpen
              ? <ChevronUp color={theme.textSecondary} size={19} />
              : <ChevronDown color={theme.textSecondary} size={19} />}
          </Pressable>
          {periodHistoryOpen ? (
            <View style={[styles.periodHistoryList, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {details.periods.map((period, index) => {
                const openingEntry = details.entries.find((entry) => entry.periodId === period.id && entry.kind === 'opening');
                const closingEntry = details.entries.find((entry) => entry.periodId === period.id && entry.kind === 'closing');
                const metadata = [
                  period.locationLabel,
                  period.meterSerialNumber ? `№ ${period.meterSerialNumber}` : null,
                  period.note,
                ].filter(Boolean).join(' · ');
                return (
                  <View
                    key={period.id}
                    style={[
                      styles.historyPeriodRow,
                      index < details.periods.length - 1 && { borderBottomColor: theme.border },
                    ]}
                  >
                    <View style={styles.historyPeriodMain}>
                      <View style={styles.periodHeading}>
                        <View style={styles.periodHeadingText}>
                          <AppText variant="label" color={theme.textPrimary}>{getReasonLabel(period.reason)}</AppText>
                          <AppText variant="caption" color={theme.textMuted}>
                            {formatDate(period.startedAt)}{period.endedAt ? ` — ${formatDate(period.endedAt)}` : ''}
                          </AppText>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: period.status === 'active' ? theme.success + '18' : theme.surfaceAccent }]}>
                          <AppText variant="micro" color={period.status === 'active' ? theme.success : theme.textMuted}>
                            {period.status === 'active' ? 'АКТИВЕН' : 'ЗАВЕРШЁН'}
                          </AppText>
                        </View>
                      </View>
                      {metadata ? (
                        <AppText variant="micro" color={theme.textMuted} numberOfLines={2}>{metadata}</AppText>
                      ) : null}
                      <View style={styles.periodValues}>
                        <View style={styles.periodValueBlock}>
                          <AppText variant="micro" color={theme.textMuted}>НАЧАЛО</AppText>
                          <AppText variant="label" color={theme.textPrimary} numeric>
                            {openingEntry ? formatScaledValue(openingEntry.valueScaled, metric) : '—'}
                          </AppText>
                        </View>
                        <View style={styles.periodValueBlock}>
                          <AppText variant="micro" color={theme.textMuted}>ОКОНЧАНИЕ</AppText>
                          <AppText variant="label" color={theme.textPrimary} numeric>
                            {closingEntry ? formatScaledValue(closingEntry.valueScaled, metric) : '—'}
                          </AppText>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <AppText variant="sectionTitle" color={theme.textPrimary}>История записей</AppText>
            <AppText variant="caption" color={theme.textMuted}>{historyEntries.length}</AppText>
          </View>

          {details.periods.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.historyFilters}
            >
              <Pressable
                onPress={() => setSelectedHistoryPeriodId(null)}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedHistoryPeriodId === null }}
                style={[
                  styles.historyFilterChip,
                  {
                    backgroundColor: selectedHistoryPeriodId === null ? theme.surfaceAccent : theme.surface,
                    borderColor: selectedHistoryPeriodId === null ? theme.primary : theme.border,
                  },
                ]}
              >
                <AppText variant="caption" color={selectedHistoryPeriodId === null ? theme.textPrimary : theme.textMuted}>
                  Все
                </AppText>
              </Pressable>
              {details.periods.map((period) => {
                const selected = selectedHistoryPeriodId === period.id;
                return (
                  <Pressable
                    key={period.id}
                    onPress={() => setSelectedHistoryPeriodId(period.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[
                      styles.historyFilterChip,
                      {
                        backgroundColor: selected ? theme.surfaceAccent : theme.surface,
                        borderColor: selected ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="caption" color={selected ? theme.textPrimary : theme.textMuted}>
                      {period.status === 'active' ? 'Текущий' : getReasonLabel(period.reason)}
                    </AppText>
                    <AppText variant="micro" color={theme.textMuted}>
                      {formatDate(period.startedAt, { day: 'numeric', month: 'short' })}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {historyEntries.length === 0 ? (
            <View style={[styles.emptyHistory, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <AppText variant="bodySmall" color={theme.textSecondary}>
                {selectedHistoryPeriodId ? 'В этом периоде записей пока нет' : 'Записей пока нет'}
              </AppText>
            </View>
          ) : (
            <View style={[styles.entryList, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {visibleHistoryEntries.map((entry, index) => {
                const title = entry.kind === 'opening'
                  ? 'Начальное значение'
                  : entry.kind === 'closing'
                    ? 'Финальное показание'
                    : entry.direction === 'income'
                      ? 'Доход'
                      : entry.direction === 'expense'
                        ? 'Расход'
                        : 'Запись';
                const subtitle = [
                  formatDate(entry.occurredAt, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
                  entry.categoryId,
                  entry.note,
                ].filter(Boolean).join(' · ');
                return (
                  <View key={entry.id}>
                    <SwipeableEntryRow
                      entryId={entry.id}
                      title={title}
                      subtitle={subtitle}
                      value={formatScaledValue(entry.valueScaled, metric)}
                      theme={theme}
                      isOpen={openEntryId === entry.id}
                      isDeleting={deletingEntryId === entry.id}
                      onOpenChange={setOpenEntryId}
                      onEdit={() => setEditingEntry(entry)}
                      onDelete={() => confirmDeleteEntry(entry)}
                    />
                    {index < visibleHistoryEntries.length - 1
                      ? <View style={[styles.separator, { backgroundColor: theme.border }]} />
                      : null}
                  </View>
                );
              })}
              {historyVisibleCount < historyEntries.length ? (
                <Pressable
                  onPress={() => setHistoryVisibleCount((count) => count + 30)}
                  style={styles.showMoreHistory}
                  accessibilityRole="button"
                >
                  <AppText variant="caption" color={theme.textSecondary}>Показать ещё</AppText>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      </ScrollView>
    );

  const screenContent = Platform.OS === 'ios' ? scrollContent : (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.screen, { backgroundColor: theme.background }]}>
      {scrollContent}
    </SafeAreaView>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: metric.name,
          headerLargeTitleEnabled: false,
          gestureEnabled: !chartInteracting,
          headerRight: () => (
            <Pressable
              onPress={showMetricActions}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Действия с показателем"
              style={{ padding: 6 }}
            >
              <MoreHorizontal color={theme.textPrimary} size={22} />
            </Pressable>
          ),
        }}
      />
      {screenContent}

      {entryOpen ? (
        <EntryModal
          key="entry"
          visible
          theme={theme}
          mode={metric.mode}
          unit={metric.unit}
          valuePlaceholder={
            metric.mode === 'counter' && details.entries[0]
              ? formatEntryPlaceholder(details.entries[0].valueScaled, metric.precision)
              : metric.mode === 'counter' ? formatEntryPlaceholder(0, metric.precision) : '0,00'
          }
          onClose={() => setEntryOpen(false)}
          onSave={async (value, occurredAt, note, direction, categoryId) => {
            if (!userId) throw new Error('Войдите в аккаунт, чтобы добавить запись.');
            await createMetricEntry(db, userId, { metricId: metric.id, value, occurredAt, note, direction, categoryId });
            void syncNow();
            setEntryOpen(false);
            await refresh();
          }}
        />
      ) : null}
      {metricEditOpen ? (
        <MetricEditModal
          visible
          theme={theme}
          initialName={metric.name}
          initialCategory={metric.categoryId}
          onClose={() => setMetricEditOpen(false)}
          onSave={async (name, categoryId) => {
            if (!userId) throw new Error('Войдите в аккаунт, чтобы изменить показатель.');
            await updateMetric(db, userId, metric.id, {
              name,
              categoryId,
              unit: metric.unit,
              icon: metric.icon,
              color: metric.color,
            });
            void syncNow();
            setMetricEditOpen(false);
            await refresh();
          }}
        />
      ) : null}
      {editingEntry ? (
        <EditEntryModal
          key={editingEntry.id}
          visible
          theme={theme}
          initialEntry={editingEntry}
          mode={metric.mode}
          precision={metric.precision}
          unit={metric.unit}
          onClose={() => setEditingEntry(null)}
          onSave={async (value, occurredAt, note, direction, categoryId) => {
            if (!userId) throw new Error('Войдите в аккаунт, чтобы изменить запись.');
            await updateMetricEntry(db, userId, metric.id, editingEntry.id, {
              value,
              occurredAt,
              note,
              direction: metric.mode === 'event' ? direction : undefined,
              categoryId,
            });
            void syncNow();
            setEditingEntry(null);
            setOpenEntryId(null);
            await refresh();
          }}
        />
      ) : null}
      {periodOpen ? (
        <NewPeriodModal
          key="new-period"
          visible
          theme={theme}
          currentLocation={activePeriod?.locationLabel ?? ''}
          showMeterFields={metric.mode === 'counter'}
          onClose={() => setPeriodOpen(false)}
          onSave={async (input) => {
            if (!userId) throw new Error('Войдите в аккаунт, чтобы начать период.');
            await startNewMetricPeriod(db, userId, { metricId: metric.id, ...input });
            void syncNow();
            setPeriodOpen(false);
            await refresh();
          }}
        />
      ) : null}
    </>
  );
}

const ENTRY_ACTION_WIDTH = 144;

function SwipeableEntryRow({
  entryId,
  title,
  subtitle,
  value,
  theme,
  isOpen,
  isDeleting,
  onOpenChange,
  onEdit,
  onDelete,
}: {
  entryId: string;
  title: string;
  subtitle: string;
  value: string;
  theme: ThemeColors;
  isOpen: boolean;
  isDeleting: boolean;
  onOpenChange: (entryId: string | null) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const startX = useRef(0);

  useEffect(() => {
    Animated.spring(translateX, {
      toValue: isOpen ? -ENTRY_ACTION_WIDTH : 0,
      useNativeDriver: true,
      damping: 24,
      stiffness: 230,
      mass: 0.8,
    }).start();
  }, [isOpen, translateX]);

  const panResponder = useMemo(
    () => PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gestureState) => {
        const horizontal = Math.abs(gestureState.dx) > 10
          && Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.2;
        return horizontal && (gestureState.dx < 0 || isOpen);
      },
      onPanResponderGrant: () => {
        startX.current = isOpen ? -ENTRY_ACTION_WIDTH : 0;
        translateX.stopAnimation();
      },
      onPanResponderMove: (_event, gestureState) => {
        const next = Math.max(
          -ENTRY_ACTION_WIDTH,
          Math.min(0, startX.current + gestureState.dx),
        );
        translateX.setValue(next);
      },
      onPanResponderRelease: (_event, gestureState) => {
        const position = startX.current + gestureState.dx;
        let shouldOpen = position <= -(ENTRY_ACTION_WIDTH * 0.45);
        if (gestureState.vx < -0.45) shouldOpen = true;
        if (gestureState.vx > 0.45) shouldOpen = false;
        onOpenChange(shouldOpen ? entryId : null);
      },
      onPanResponderTerminate: () => onOpenChange(null),
      onPanResponderTerminationRequest: () => false,
    }),
    [entryId, isOpen, onOpenChange, translateX],
  );

  return (
    <View style={styles.entrySwipeItem}>
      <View style={styles.entryActions} pointerEvents={isOpen ? 'auto' : 'none'}>
        <Pressable
          onPress={() => {
            onOpenChange(null);
            onEdit();
          }}
          accessibilityRole="button"
          accessibilityLabel="Редактировать запись"
          style={[styles.entryActionButton, { backgroundColor: theme.surfaceAccent }]}
        >
          <Pencil size={17} color={theme.textPrimary} />
          <AppText variant="micro" color={theme.textPrimary}>Изменить</AppText>
        </Pressable>
        <Pressable
          onPress={() => {
            onOpenChange(null);
            onDelete();
          }}
          disabled={isDeleting}
          accessibilityRole="button"
          accessibilityLabel="Удалить запись"
          style={[styles.entryActionButton, { backgroundColor: theme.error + '18' }]}
        >
          {isDeleting
            ? <ActivityIndicator size="small" color={theme.error} />
            : <Trash2 size={17} color={theme.error} />}
          <AppText variant="micro" color={theme.error}>Удалить</AppText>
        </Pressable>
      </View>
      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.entryRow,
          {
            backgroundColor: theme.surface,
            transform: [{ translateX }],
          },
        ]}
        accessibilityLabel={`${title}. ${subtitle}. ${value}`}
        accessibilityHint="Смахните влево, чтобы изменить или удалить запись"
      >
        <View style={styles.entryMain}>
          <AppText variant="label" color={theme.textPrimary} numberOfLines={1}>{title}</AppText>
          <AppText variant="caption" color={theme.textMuted} numberOfLines={2}>{subtitle}</AppText>
        </View>
        <AppText variant="label" color={theme.textPrimary} numeric style={styles.entryValue}>
          {value}
        </AppText>
      </Animated.View>
    </View>
  );
}

function EntryModal({
  visible,
  theme,
  mode,
  unit,
  valuePlaceholder,
  onClose,
  onSave,
}: {
  visible: boolean;
  theme: ThemeColors;
  mode: 'counter' | 'event' | 'measurement';
  unit: string;
  valuePlaceholder: string;
  onClose: () => void;
  onSave: (value: string, occurredAt: string, note: string, direction: MetricDirection, categoryId: string) => Promise<void>;
}) {
  const [value, setValue] = useState('');
  const [date, setDate] = useState(formatDateInput(new Date()));
  const [note, setNote] = useState('');
  const [direction, setDirection] = useState<MetricDirection>('expense');
  const [categoryId, setCategoryId] = useState('Продукты');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!value.trim()) {
      setError('Укажи значение записи.');
      return;
    }
    const occurredAt = parseDateInput(date);
    if (!occurredAt) {
      setError('Укажи дату в формате ДД.ММ.ГГГГ.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(value, occurredAt, note, direction, categoryId);
      setValue('');
      setDate(formatDateInput(new Date()));
      setNote('');
      setCategoryId('Продукты');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить запись.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.modalSheet, { backgroundColor: theme.background }]}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHandle} />
            <View style={styles.modalTitleRow}>
              <View style={styles.modalTitleCopy}>
                <AppText variant="sectionTitle" color={theme.textPrimary}>
                  {mode === 'counter' ? 'Новое показание' : mode === 'event' ? 'Новая операция' : 'Новое измерение'}
                </AppText>
                <AppText variant="caption" color={theme.textMuted}>Запись сохранится на этом устройстве</AppText>
              </View>
              <Pressable onPress={onClose} style={[styles.closeButton, { backgroundColor: theme.surface }]}>
                <X size={18} color={theme.textSecondary} />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <AppText variant="label" color={theme.textSecondary}>Дата записи</AppText>
            <TextInput
              value={date}
              onChangeText={setDate}
              placeholder="ДД.ММ.ГГГГ"
              placeholderTextColor={theme.textMuted}
              keyboardType="numbers-and-punctuation"
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
            {mode === 'event' ? (
              <View style={styles.directionRow}>
                {(['expense', 'income'] as const).map((item) => {
                  const selected = direction === item;
                  return (
                    <Pressable
                      key={item}
                      onPress={() => setDirection(item)}
                      style={[styles.directionChip, { backgroundColor: selected ? theme.surfaceAccent : theme.surface, borderColor: selected ? theme.primary : theme.border }]}
                    >
                      <AppText variant="label" color={selected ? theme.textPrimary : theme.textMuted}>{item === 'expense' ? 'Расход' : 'Доход'}</AppText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {mode === 'event' ? (
              <>
                <AppText variant="label" color={theme.textSecondary}>Категория</AppText>
                <TextInput
                  value={categoryId}
                  onChangeText={setCategoryId}
                  placeholder="Продукты, транспорт, жильё…"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
              </>
            ) : null}
            <AppText variant="label" color={theme.textSecondary}>Значение · {unit}</AppText>
            <TextInput
              value={value}
              onChangeText={setValue}
              keyboardType="decimal-pad"
              placeholder={valuePlaceholder}
              placeholderTextColor={theme.textMuted}
              style={[styles.input, styles.valueInput, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
            <AppText variant="label" color={theme.textSecondary}>Комментарий (необязательно)</AppText>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Добавить заметку"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
            {error ? <AppText variant="caption" color={theme.error}>{error}</AppText> : null}
            <Pressable onPress={() => void submit()} disabled={saving} style={[styles.submitButton, { backgroundColor: theme.primary, opacity: saving ? 0.6 : 1 }]}>
              {saving ? <ActivityIndicator color={theme.textOnAccent} /> : <Check color={theme.textOnAccent} size={18} />}
              <AppText variant="button" color={theme.textOnAccent}>Сохранить запись</AppText>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}


function MetricEditModal({
  visible,
  theme,
  initialName,
  initialCategory,
  onClose,
  onSave,
}: {
  visible: boolean;
  theme: ThemeColors;
  initialName: string;
  initialCategory: string;
  onClose: () => void;
  onSave: (name: string, categoryId: string) => Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [category, setCategory] = useState(initialCategory);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim()) {
      setError('Укажите название показателя.');
      return;
    }
    if (!category.trim()) {
      setError('Укажите категорию показателя.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(name.trim(), category.trim());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось сохранить изменения.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.modalSheet, { backgroundColor: theme.background }]}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHandle} />
            <View style={styles.modalTitleRow}>
              <View style={styles.modalTitleCopy}>
                <AppText variant="sectionTitle" color={theme.textPrimary}>Изменить показатель</AppText>
                <AppText variant="caption" color={theme.textMuted}>История и показания сохранятся</AppText>
              </View>
              <Pressable onPress={onClose} style={[styles.closeButton, { backgroundColor: theme.surface }]}>
                <X size={18} color={theme.textSecondary} />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <AppText variant="label" color={theme.textSecondary}>Название</AppText>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Название показателя"
              placeholderTextColor={theme.textMuted}
              maxLength={120}
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
            <AppText variant="label" color={theme.textSecondary}>Категория</AppText>
            <TextInput
              value={category}
              onChangeText={setCategory}
              placeholder="Категория"
              placeholderTextColor={theme.textMuted}
              maxLength={80}
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
            {error ? <AppText variant="caption" color={theme.error}>{error}</AppText> : null}
            <Pressable onPress={() => void submit()} disabled={saving} style={[styles.submitButton, { backgroundColor: theme.primary, opacity: saving ? 0.6 : 1 }]}>
              {saving ? <ActivityIndicator color={theme.textOnAccent} /> : <Check color={theme.textOnAccent} size={18} />}
              <AppText variant="button" color={theme.textOnAccent}>Сохранить</AppText>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function EditEntryModal({
  visible,
  theme,
  initialEntry,
  mode,
  precision,
  unit,
  onClose,
  onSave,
}: {
  visible: boolean;
  theme: ThemeColors;
  initialEntry: MetricEntry;
  mode: 'counter' | 'event' | 'measurement';
  precision: number;
  unit: string;
  onClose: () => void;
  onSave: (value: string, occurredAt: string, note: string, direction: MetricDirection, categoryId: string) => Promise<void>;
}) {
  const [value, setValue] = useState(
    (initialEntry.valueScaled / 10 ** precision).toFixed(precision).replace('.', ','),
  );
  const [date, setDate] = useState(formatDateInput(new Date(initialEntry.occurredAt)));
  const [note, setNote] = useState(initialEntry.note ?? '');
  const [direction, setDirection] = useState<MetricDirection>(initialEntry.direction ?? 'expense');
  const [categoryId, setCategoryId] = useState(initialEntry.categoryId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!value.trim()) {
      setError('Укажи значение записи.');
      return;
    }
    const occurredAt = parseDateInput(date, new Date(initialEntry.occurredAt));
    if (!occurredAt) {
      setError('Укажи дату в формате ДД.ММ.ГГГГ.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(value, occurredAt, note, direction, categoryId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось изменить запись.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.modalSheet, { backgroundColor: theme.background }]}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHandle} />
            <View style={styles.modalTitleRow}>
              <View style={styles.modalTitleCopy}>
                <AppText variant="sectionTitle" color={theme.textPrimary}>Редактировать запись</AppText>
                <AppText variant="caption" color={theme.textMuted}>Дата: {formatDate(initialEntry.occurredAt)}</AppText>
              </View>
              <Pressable onPress={onClose} style={[styles.closeButton, { backgroundColor: theme.surface }]}>
                <X size={18} color={theme.textSecondary} />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <AppText variant="label" color={theme.textSecondary}>Дата записи</AppText>
            <TextInput
              value={date}
              onChangeText={setDate}
              placeholder="ДД.ММ.ГГГГ"
              placeholderTextColor={theme.textMuted}
              keyboardType="numbers-and-punctuation"
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
            {mode === 'event' ? (
              <>
                <View style={styles.directionRow}>
                  {(['expense', 'income'] as const).map((item) => {
                    const selected = direction === item;
                    return (
                      <Pressable
                        key={item}
                        onPress={() => setDirection(item)}
                        style={[styles.directionChip, { backgroundColor: selected ? theme.surfaceAccent : theme.surface, borderColor: selected ? theme.primary : theme.border }]}
                      >
                        <AppText variant="label" color={selected ? theme.textPrimary : theme.textMuted}>
                          {item === 'expense' ? 'Расход' : 'Доход'}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
                <AppText variant="label" color={theme.textSecondary}>Категория</AppText>
                <TextInput
                  value={categoryId}
                  onChangeText={setCategoryId}
                  placeholder="Продукты, транспорт, жильё…"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
              </>
            ) : null}
            <AppText variant="label" color={theme.textSecondary}>Значение · {unit}</AppText>
            <TextInput
              value={value}
              onChangeText={setValue}
              keyboardType="decimal-pad"
              placeholder="0,00"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, styles.valueInput, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
            <AppText variant="label" color={theme.textSecondary}>Комментарий</AppText>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Добавить заметку"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
            {error ? <AppText variant="caption" color={theme.error}>{error}</AppText> : null}
            <Pressable onPress={() => void submit()} disabled={saving} style={[styles.submitButton, { backgroundColor: theme.primary, opacity: saving ? 0.6 : 1 }]}>
              {saving ? <ActivityIndicator color={theme.textOnAccent} /> : <Check color={theme.textOnAccent} size={18} />}
              <AppText variant="button" color={theme.textOnAccent}>Сохранить изменения</AppText>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function NewPeriodModal({
  visible,
  theme,
  currentLocation,
  showMeterFields,
  onClose,
  onSave,
}: {
  visible: boolean;
  theme: ThemeColors;
  currentLocation: string;
  showMeterFields: boolean;
  onClose: () => void;
  onSave: (input: {
    reason: Exclude<MetricReason, 'initial'>;
    locationLabel: string;
    meterSerialNumber: string;
    openingValue: string;
    closingValue: string;
    note: string;
  }) => Promise<void>;
}) {
  const [reason, setReason] = useState<Exclude<MetricReason, 'initial'>>(showMeterFields ? 'meter_replacement' : 'other');
  const [location, setLocation] = useState(currentLocation);
  const [serial, setSerial] = useState('');
  const [openingValue, setOpeningValue] = useState('');
  const [closingValue, setClosingValue] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (reason === 'relocation' && !location.trim()) {
      setError('Укажи новый адрес или объект.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({ reason, locationLabel: location, meterSerialNumber: serial, openingValue, closingValue, note });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось начать новый период.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.modalSheet, { backgroundColor: theme.background }]}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHandle} />
            <View style={styles.modalTitleRow}>
              <View style={styles.modalTitleCopy}>
                <AppText variant="sectionTitle" color={theme.textPrimary}>Новый период</AppText>
                <AppText variant="caption" color={theme.textMuted}>Старая история останется нетронутой</AppText>
              </View>
              <Pressable onPress={onClose} style={[styles.closeButton, { backgroundColor: theme.surface }]}>
                <X size={18} color={theme.textSecondary} />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <AppText variant="label" color={theme.textSecondary}>Причина перехода</AppText>
            <View style={styles.reasonList}>
              {(showMeterFields ? [
                { value: 'meter_replacement', label: 'Замена счётчика' },
                { value: 'relocation', label: 'Переезд' },
                { value: 'reset', label: 'Сброс отсчёта' },
                { value: 'other', label: 'Другое' },
              ] as const : [
                { value: 'relocation', label: 'Смена объекта' },
                { value: 'reset', label: 'Начать новый отсчёт' },
                { value: 'other', label: 'Другое' },
              ] as const).map((item) => {
                const selected = reason === item.value;
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => setReason(item.value)}
                    style={[styles.reasonOption, { backgroundColor: selected ? theme.surfaceAccent : theme.surface, borderColor: selected ? theme.primary : theme.border }]}
                  >
                    <AppText variant="label" color={selected ? theme.textPrimary : theme.textSecondary}>{item.label}</AppText>
                    {selected ? <Check color={theme.primary} size={16} /> : null}
                  </Pressable>
                );
              })}
            </View>
            {reason === 'relocation' || !showMeterFields ? (
              <>
                <AppText variant="label" color={theme.textSecondary}>{reason === 'relocation' ? 'Новый адрес или объект' : 'Объект или контекст'}</AppText>
                <TextInput
                  value={location}
                  onChangeText={setLocation}
                  placeholder="Новый объект"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
              </>
            ) : null}
            {showMeterFields ? (
              <>
                <AppText variant="label" color={theme.textSecondary}>Финальное показание старого счётчика</AppText>
                <TextInput
                  value={closingValue}
                  onChangeText={setClosingValue}
                  keyboardType="decimal-pad"
                  placeholder="Необязательно"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
                <AppText variant="label" color={theme.textSecondary}>Начальное показание нового счётчика</AppText>
                <TextInput
                  value={openingValue}
                  onChangeText={setOpeningValue}
                  keyboardType="decimal-pad"
                  placeholder="Необязательно"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
                <AppText variant="label" color={theme.textSecondary}>Серийный номер нового счётчика</AppText>
                <TextInput
                  value={serial}
                  onChangeText={setSerial}
                  placeholder="Номер прибора"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
              </>
            ) : null}
            <AppText variant="label" color={theme.textSecondary}>Комментарий</AppText>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Что изменилось?"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
            <View style={[styles.notice, { backgroundColor: theme.surfaceAccent }]}>
              <RefreshCw color={theme.textSecondary} size={17} />
              <AppText variant="caption" color={theme.textSecondary}>
                Новый период начнётся сегодня. Если финальное показание неизвестно, оставь поле пустым — приложение не будет рассчитывать расход через границу периодов.
              </AppText>
            </View>
            {error ? <AppText variant="caption" color={theme.error}>{error}</AppText> : null}
            <Pressable onPress={() => void submit()} disabled={saving} style={[styles.submitButton, { backgroundColor: theme.primary, opacity: saving ? 0.6 : 1 }]}>
              {saving ? <ActivityIndicator color={theme.textOnAccent} /> : <RefreshCw color={theme.textOnAccent} size={17} />}
              <AppText variant="button" color={theme.textOnAccent}>Начать новый период</AppText>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 24, gap: 20 },
  centerState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 14 },
  heroCard: { borderWidth: 1, borderRadius: 22, padding: 18, gap: 7 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  largeIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  heroMeta: { flex: 1, gap: 4 },
  heroValue: { marginTop: 7 },
  heroDivider: { height: StyleSheet.hairlineWidth, marginTop: 10, marginBottom: 5 },
  statRow: { flexDirection: 'row', gap: 18 },
  statBlock: { flex: 1, gap: 4 },
  actionsRow: { width: '100%' },
  actionButton: { width: '100%', minHeight: 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 14 },
  trendCard: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 10 },
  trendValue: { alignItems: 'flex-end', gap: 3 },
  trendFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  categoryCard: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 14 },
  categoryRow: { gap: 7 },
  categoryHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  categoryTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  categoryFill: { height: 6, borderRadius: 3 },
  section: { gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitleBlock: { gap: 3, flex: 1 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 5 },
  historyToggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  periodHistoryList: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  historyPeriodRow: { paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  historyPeriodMain: { gap: 8 },
  periodHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  periodHeadingText: { flex: 1, gap: 3 },
  periodValues: { flexDirection: 'row', gap: 18 },
  periodValueBlock: { flex: 1, gap: 3 },
  emptyHistory: { borderWidth: 1, borderRadius: 16, padding: 18, gap: 5 },
  historyFilters: { flexDirection: 'row', gap: 7, paddingBottom: 2 },
  historyFilterChip: { minHeight: 38, borderRadius: 11, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6, justifyContent: 'center', gap: 1 },
  entryList: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  entrySwipeItem: { minHeight: 70, overflow: 'hidden' },
  entryActions: { position: 'absolute', top: 0, right: 0, bottom: 0, width: ENTRY_ACTION_WIDTH, flexDirection: 'row' },
  entryActionButton: { width: ENTRY_ACTION_WIDTH / 2, alignItems: 'center', justifyContent: 'center', gap: 4 },
  entryRow: { minHeight: 70, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  entryMain: { flex: 1, minWidth: 0, gap: 4 },
  entryValue: { maxWidth: '42%', textAlign: 'right' },
  showMoreHistory: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: 13 },
  secondaryButton: { paddingHorizontal: 15, paddingVertical: 11, borderRadius: 12 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  modalSheet: { maxHeight: '94%', minHeight: '52%', borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden' },
  modalHeader: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, gap: 12 },
  modalHandle: { width: 38, height: 5, borderRadius: 3, backgroundColor: '#777777', alignSelf: 'center', opacity: 0.45 },
  modalTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  modalTitleCopy: { flex: 1, gap: 3 },
  closeButton: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modalContent: { paddingHorizontal: 20, paddingBottom: 34, gap: 14 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, fontSize: 15 },
  valueInput: { minHeight: 58, fontSize: 24, fontWeight: '600' },
  directionRow: { flexDirection: 'row', gap: 9 },
  directionChip: { flex: 1, minHeight: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  reasonList: { gap: 8 },
  reasonOption: { minHeight: 45, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 13 },
  notice: { borderRadius: 13, padding: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  submitButton: { minHeight: 50, borderRadius: 15, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
});
