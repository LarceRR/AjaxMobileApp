import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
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
  CalendarDays,
  Check,
  Clock3,
  Gauge,
  MapPin,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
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
  getModeLabel,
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
  const [selectedTrendIndex, setSelectedTrendIndex] = useState(0);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<MetricEntry | null>(null);
  const [metricEditOpen, setMetricEditOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (!metricId || !userId) return;
    setLoading(true);
    setError(null);
    try {
      setDetails(await getMetricDetails(db, userId, String(metricId)));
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

  const trendIndex = Math.min(selectedTrendIndex, Math.max(0, trendPoints.length - 1));
  const selectedTrend = trendPoints[trendIndex];

  const removeEntry = useCallback(async (entryId: string) => {
    if (!metric?.id || !userId) return;
    setDeletingEntryId(entryId);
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

  const showEntryActions = (entry: MetricEntry) => {
    Alert.alert(
      'Действия с записью',
      'Выбери, что нужно сделать.',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Редактировать', onPress: () => setEditingEntry(entry) },
        { text: 'Удалить', style: 'destructive', onPress: () => confirmDeleteEntry(entry) },
      ],
    );
  };

  const showMetricActions = () => {
    if (!metric) return;
    Alert.alert(
      'Показатель',
      metric.archivedAt ? 'Это показатель находится в архиве.' : 'Выберите действие.',
      [
        { text: 'Отмена', style: 'cancel' },
        ...(!metric.archivedAt ? [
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
                {metric.mode === 'event' ? 'РАСХОДЫ ЗА МЕСЯЦ' : 'ТЕКУЩЕЕ ЗНАЧЕНИЕ'}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {metric.activePeriodTitle ?? 'Нет активного периода'}
              </AppText>
            </View>
            {metric.activePeriodId ? (
              <View style={[styles.activeDot, { backgroundColor: theme.success }]} />
            ) : null}
          </View>
          <AppText variant="metricLarge" color={theme.textPrimary} numeric style={styles.heroValue}>
            {metric.mode === 'event'
              ? formatScaledValue(eventTotals?.expenses ?? 0, metric)
              : formatScaledValue(currentValue, metric)}
          </AppText>
          <AppText variant="caption" color={theme.textMuted}>
            {metric.activePeriodStartedAt
              ? `Учёт с ${formatDate(metric.activePeriodStartedAt)}`
              : 'Создай новый период, чтобы продолжить учёт'}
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
          <Pressable
            onPress={() => setPeriodOpen(true)}
            style={[styles.actionButton, styles.secondaryAction, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <RefreshCw color={theme.textPrimary} size={17} />
            <AppText variant="label" color={theme.textPrimary}>Новый период</AppText>
          </Pressable>
        </View>

        {metric.mode === 'counter' ? (
          <CounterAnalytics
            metric={metric}
            entries={details.entries}
            dynamicPoints={trendPoints}
            theme={theme}
            color={tint}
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

        {metric.activePeriodId ? (
          <View style={[styles.periodCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleBlock}>
                <AppText variant="sectionTitle" color={theme.textPrimary}>Текущий период</AppText>
                <AppText variant="caption" color={theme.textMuted}>Контекст, в котором ведётся учёт</AppText>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: theme.success + '20' }]}>
                <View style={[styles.statusDot, { backgroundColor: theme.success }]} />
                <AppText variant="micro" color={theme.success}>АКТИВЕН</AppText>
              </View>
            </View>
            <DetailLine icon={CalendarDays} label="Начало" value={formatDate(metric.activePeriodStartedAt)} theme={theme} />
            {activePeriod?.locationLabel ? (
              <DetailLine icon={MapPin} label="Объект" value={activePeriod.locationLabel ?? ''} theme={theme} />
            ) : null}
            {activePeriod?.meterSerialNumber ? (
              <DetailLine icon={Gauge} label="Счётчик" value={activePeriod.meterSerialNumber ?? ''} theme={theme} />
            ) : null}up
          </View>
        ) : null}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleBlock}>
              <AppText variant="sectionTitle" color={theme.textPrimary}>История периодов</AppText>
              <AppText variant="caption" color={theme.textMuted}>Смена адреса и приборов учёта</AppText>
            </View>
            <AppText variant="caption" color={theme.textMuted}>{details.periods.length}</AppText>
          </View>
          {details.periods.length === 0 ? (
            <AppText variant="caption" color={theme.textMuted}>Периоды ещё не созданы.</AppText>
          ) : details.periods.map((period, index) => {
            const openingEntry = details.entries.find((entry) => entry.periodId === period.id && entry.kind === 'opening');
            const closingEntry = details.entries.find((entry) => entry.periodId === period.id && entry.kind === 'closing');
            return (
              <View key={period.id} style={[styles.historyPeriod, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.periodHeading}>
                  <View style={styles.periodHeadingText}>
                    <AppText variant="label" color={theme.textPrimary}>{period.title}</AppText>
                    <AppText variant="caption" color={theme.textMuted}>{getReasonLabel(period.reason)}</AppText>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: period.status === 'active' ? theme.success + '20' : theme.surfaceAccent }]}>
                    <AppText variant="micro" color={period.status === 'active' ? theme.success : theme.textMuted}>
                      {period.status === 'active' ? 'ТЕКУЩИЙ' : 'ЗАВЕРШЁН'}
                    </AppText>
                  </View>
                </View>
                <AppText variant="caption" color={theme.textSecondary}>
                  {formatDate(period.startedAt)}{period.endedAt ? ` — ${formatDate(period.endedAt)}` : ' — по настоящее время'}
                </AppText>
                {period.locationLabel ? <AppText variant="caption" color={theme.textSecondary}>{period.locationLabel}</AppText> : null}
                <View style={[styles.periodValues, { borderTopColor: theme.border }]}>
                  <View style={styles.periodValueBlock}>
                    <AppText variant="micro" color={theme.textMuted}>НАЧАЛЬНОЕ</AppText>
                    <AppText variant="label" color={theme.textPrimary} numeric>
                      {openingEntry ? formatScaledValue(openingEntry.valueScaled, metric) : 'Не указано'}
                    </AppText>
                  </View>
                  <View style={styles.periodValueBlock}>
                    <AppText variant="micro" color={theme.textMuted}>ФИНАЛЬНОЕ</AppText>
                    <AppText variant="label" color={theme.textPrimary} numeric>
                      {closingEntry ? formatScaledValue(closingEntry.valueScaled, metric) : period.status === 'closed' ? 'Не записано' : '—'}
                    </AppText>
                  </View>
                </View>
                {period.note ? <AppText variant="caption" color={theme.textMuted}>{period.note}</AppText> : null}
              </View>
            );
          })}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleBlock}>
              <AppText variant="sectionTitle" color={theme.textPrimary}>История записей</AppText>
              <AppText variant="caption" color={theme.textMuted}>Последние изменения показателя</AppText>
            </View>
            <AppText variant="caption" color={theme.textMuted}>{details.entries.length}</AppText>
          </View>
          {details.entries.length === 0 ? (
            <View style={[styles.emptyHistory, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <AppText variant="bodySmall" color={theme.textSecondary}>Записей пока нет</AppText>
              <AppText variant="caption" color={theme.textMuted}>Добавь первое значение, чтобы начать историю.</AppText>
            </View>
          ) : (
            <View style={[styles.entryList, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {details.entries.slice(0, 30).map((entry, index) => (
                <View key={entry.id}>
                  {index > 0 ? <View style={[styles.separator, { backgroundColor: theme.border }]} /> : null}
                  <Pressable
                    style={styles.entryRow}
                    onLongPress={() => showEntryActions(entry)}
                    delayLongPress={350}
                    accessibilityRole="button"
                    accessibilityHint="Удерживайте, чтобы редактировать или удалить запись"
                  >
                    <View style={[styles.entryDot, { backgroundColor: entry.kind === 'opening' ? theme.info : entry.kind === 'closing' ? theme.warn : tint }]} />
                    <View style={styles.entryMain}>
                      <AppText variant="label" color={theme.textPrimary}>
                        {entry.kind === 'opening' ? 'Начальное значение' : entry.kind === 'closing' ? 'Финальное показание' : entry.direction === 'income' ? 'Доход' : entry.direction === 'expense' ? 'Расход' : 'Запись'}
                      </AppText>
                      <AppText variant="caption" color={theme.textMuted}>
                        {formatDate(entry.occurredAt, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        {entry.categoryId ? ` · ${entry.categoryId}` : ''}{entry.note ? ` · ${entry.note}` : ''}
                      </AppText>
                      <AppText variant="micro" color={theme.textMuted}>{details.periods.find((period) => period.id === entry.periodId)?.title ?? 'Период'}</AppText>
                    </View>
                    <View style={styles.entryTrailing}>
                      <AppText variant="label" color={theme.textPrimary} numeric>
                        {formatScaledValue(entry.valueScaled, metric)}
                      </AppText>
                      {deletingEntryId === entry.id ? (
                        <ActivityIndicator size="small" color={theme.error} />
                      ) : (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Удалить запись"
                          disabled={deletingEntryId !== null}
                          onPress={() => confirmDeleteEntry(entry)}
                          hitSlop={6}
                          style={[
                            styles.deleteEntryButton,
                            {
                              backgroundColor: theme.surfaceAccent,
                              borderColor: theme.border,
                              opacity: deletingEntryId !== null ? 0.45 : 1,
                            },
                          ]}
                        >
                          <Trash2 size={16} color={theme.error} />
                        </Pressable>
                      )}
                    </View>
                  </Pressable>
                </View>
              ))}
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

function DetailLine({
  icon: Icon,
  label,
  value,
  theme,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  theme: ThemeColors;
}) {
  return (
    <View style={styles.detailLine}>
      <Icon color={theme.iconMuted} size={16} />
      <AppText variant="caption" color={theme.textMuted} style={styles.detailLabel}>{label}</AppText>
      <AppText variant="label" color={theme.textPrimary} style={styles.detailValue} numberOfLines={2}>{value}</AppText>
    </View>
  );
}

function EntryModal({
  visible,
  theme,
  mode,
  unit,
  onClose,
  onSave,
}: {
  visible: boolean;
  theme: ThemeColors;
  mode: 'counter' | 'event' | 'measurement';
  unit: string;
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
              placeholder="0,00"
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
  activeDot: { width: 8, height: 8, borderRadius: 4 },
  heroValue: { marginTop: 7 },
  heroDivider: { height: StyleSheet.hairlineWidth, marginTop: 10, marginBottom: 5 },
  statRow: { flexDirection: 'row', gap: 18 },
  statBlock: { flex: 1, gap: 4 },
  actionsRow: { flexDirection: 'row', gap: 9 },
  actionButton: { flex: 1, minHeight: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 9 },
  secondaryAction: { borderWidth: 1 },
  periodCard: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 13 },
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
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  detailLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  detailLabel: { width: 88 },
  detailValue: { flex: 1, textAlign: 'right' },
  historyPeriod: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  periodHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  periodHeadingText: { flex: 1, gap: 2 },
  periodValues: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 12 },
  periodValueBlock: { flex: 1, gap: 4 },
  emptyHistory: { borderWidth: 1, borderRadius: 16, padding: 18, gap: 5 },
  entryList: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 13 },
  entryRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  entryDot: { width: 8, height: 8, borderRadius: 4 },
  entryMain: { flex: 1, minWidth: 0, gap: 3 },
  entryTrailing: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  deleteEntryButton: { width: 32, height: 32, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 18 },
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
