import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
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
  useColorScheme,
  View,
} from 'react-native';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronRight,
  Gauge,
  Home,
  Plus,
  Search,
  X,
} from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { themes, type ThemeColors } from '../../theme/colors';
import { AppText } from '../Typography';
import {
  getMetricSummaries,
  startGroupMetricPeriod,
} from '../../features/metrics/metricsRepository';
import { formatDate, formatRelativeDate, formatScaledValue, getModeLabel } from '../../features/metrics/metricsUtils';
import type { MetricMode, MetricSummary } from '../../features/metrics/types';
import { getMetricIcon, getMetricTint } from '../../features/metrics/metricAppearance';
import { useAuth } from '../../features/auth/AuthProvider';
import { useMetricsSync } from '../../features/metrics/MetricsSyncProvider';
import {
  getMetricsSyncConflicts,
  type MetricsSyncConflict,
} from '../../features/metrics/metricsSync';

type FilterMode = 'all' | MetricMode;

const MODES: { value: FilterMode; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'counter', label: 'Счётчики' },
  { value: 'event', label: 'Журналы' },
  { value: 'measurement', label: 'Замеры' },
];

function formatModeDetail(metric: MetricSummary) {
  if (metric.mode === 'counter') {
    return metric.activeMeterSerialNumber
      ? `Счётчик № ${metric.activeMeterSerialNumber}`
      : metric.activeLocationLabel || 'Накопительный учёт';
  }
  if (metric.mode === 'event') return metric.categoryId === 'finance' ? 'Финансы' : 'Журнал событий';
  return metric.activeLocationLabel || 'История измерений';
}

export function MetricsCenterScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { user } = useAuth();
  const {
    state: syncState,
    summary: syncSummary,
    syncNow,
    resolveConflict,
  } = useMetricsSync();
  const userId = user?.id ?? '';
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const [metrics, setMetrics] = useState<MetricSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [moveOpen, setMoveOpen] = useState(false);
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const [syncConflicts, setSyncConflicts] = useState<MetricsSyncConflict[]>([]);

  const refresh = useCallback(async () => {
    if (!userId) {
      setMetrics([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      setMetrics(await getMetricSummaries(db, userId, { limit: 500 }));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Не удалось загрузить показатели.');
    } finally {
      setLoading(false);
    }
  }, [db, userId]);

  const refreshConflicts = useCallback(async () => {
    if (!userId) {
      setSyncConflicts([]);
      return;
    }
    try {
      setSyncConflicts(await getMetricsSyncConflicts(db, userId));
    } catch {
      setSyncConflicts([]);
    }
  }, [db, userId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      void refreshConflicts();
    }, [refresh, refreshConflicts]),
  );

  useEffect(() => {
    void refreshConflicts();
  }, [refreshConflicts, syncSummary.conflicts, syncSummary.rejected]);

  const visibleMetrics = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('ru-RU');
    return metrics.filter((metric) => {
      const matchesMode = filter === 'all' || metric.mode === filter;
      const haystack = [
        metric.name,
        metric.categoryId,
        metric.unit,
        metric.activeLocationLabel ?? '',
        metric.activeMeterSerialNumber ?? '',
      ].join(' ').toLocaleLowerCase('ru-RU');
      return matchesMode && (!term || haystack.includes(term));
    });
  }, [filter, metrics, search]);

  const counts = useMemo(() => ({
    counter: metrics.filter((item) => item.mode === 'counter').length,
    event: metrics.filter((item) => item.mode === 'event').length,
    measurement: metrics.filter((item) => item.mode === 'measurement').length,
  }), [metrics]);

  const scrollContent = (
      <ScrollView
        style={[styles.screen, { backgroundColor: theme.background }]}
        contentInsetAdjustmentBehavior={Platform.OS === 'ios' ? 'automatic' : 'never'}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.overviewRow}>
          <View style={[styles.overviewCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <AppText variant="metric" color={theme.textPrimary} numeric>{metrics.length}</AppText>
            <AppText variant="caption" color={theme.textMuted}>Показателей</AppText>
          </View>
          <View style={[styles.overviewCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <AppText variant="metric" color={theme.textPrimary} numeric>{counts.counter}</AppText>
            <AppText variant="caption" color={theme.textMuted}>Счётчиков</AppText>
          </View>
          <View style={[styles.overviewCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <AppText variant="metric" color={theme.textPrimary} numeric>{counts.event + counts.measurement}</AppText>
            <AppText variant="caption" color={theme.textMuted}>Другое</AppText>
          </View>
        </View>

        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Search color={theme.iconMuted} size={19} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Найти показатель, адрес или счётчик"
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel="Поиск показателей"
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <X size={17} color={theme.iconMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {MODES.map((item) => {
            const selected = filter === item.value;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setFilter(item.value)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: selected ? theme.primary : theme.surface,
                    borderColor: selected ? theme.primary : theme.border,
                  },
                ]}
              >
                <AppText variant="label" color={selected ? theme.textOnAccent : theme.textSecondary}>
                  {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.listHeader}>
          <View>
            <AppText variant="sectionTitle" color={theme.textPrimary}>Мои показатели</AppText>
            <AppText variant="caption" color={theme.textMuted}>
              {visibleMetrics.length} {visibleMetrics.length === 1 ? 'элемент' : 'элементов'} · обновляются по мере записей
              {'\n'}
              {syncState === 'syncing'
                ? 'Синхронизация…'
                : syncState === 'offline'
                  ? 'Нет соединения · изменения сохранены локально'
                  : syncSummary.pending > 0
                    ? `Ожидает отправки: ${syncSummary.pending}`
                    : 'Данные сохранены на устройстве'}
            </AppText>
            {syncSummary.conflicts + syncSummary.rejected > 0 ? (
              <Pressable
                onPress={() => setConflictsOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Открыть конфликты синхронизации"
                hitSlop={6}
                style={{ marginTop: 5, alignSelf: 'flex-start' }}
              >
                <AppText variant="caption" color={theme.error}>
                  Требуют внимания: {syncSummary.conflicts + syncSummary.rejected}
                </AppText>
              </Pressable>
            ) : null}
            {syncState === 'offline' || syncState === 'error' ? (
              <Pressable onPress={() => void syncNow()} hitSlop={6} style={{ marginTop: 4, alignSelf: 'flex-start' }}>
                <AppText variant="caption" color={theme.primary}>Повторить синхронизацию</AppText>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setMoveOpen(true)
            disabled={metrics.filter((item) => item.activePeriodId).length === 0}
            style={[styles.textAction, { opacity: metrics.length ? 1 : 0.4 }]}
          >
            <Home color={theme.textSecondary} size={15} />
            <AppText variant="caption" color={theme.textSecondary}>Переезд</AppText>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator color={theme.primary} />
            <AppText variant="caption" color={theme.textMuted}>Загружаем локальные данные…</AppText>
          </View>
        ) : loadError ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <AppText variant="bodySmall" color={theme.error}>{loadError}</AppText>
            <Pressable onPress={() => void refresh()} style={[styles.retryButton, { backgroundColor: theme.primary }]}>
              <AppText variant="label" color={theme.textOnAccent}>Повторить</AppText>
            </Pressable>
          </View>
        ) : visibleMetrics.length > 0 ? (
          <View style={[styles.listCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {visibleMetrics.map((metric, index) => {
              const MetricIcon = getMetricIcon(metric.icon);
              const tint = getMetricTint(metric.color, theme);
              return (
                <View key={metric.id}>
                  {index > 0 ? <View style={[styles.separator, { backgroundColor: theme.border }]} /> : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(`/metrics/${metric.id}`)}
                    style={({ pressed }) => [styles.metricItem, pressed && styles.pressed]}
                  >
                    <View style={[styles.metricIcon, { backgroundColor: theme.surfaceAccent }]}>
                      <MetricIcon color={tint} size={21} strokeWidth={2} />
                    </View>
                    <View style={styles.metricMain}>
                      <View style={styles.metricNameRow}>
                        <AppText variant="bodySmall" color={theme.textPrimary} numberOfLines={1} style={styles.metricName}>
                          {metric.name}
                        </AppText>
                        {metric.periodCount > 1 ? (
                          <View style={[styles.periodCount, { backgroundColor: theme.surfaceAccent }]}>
                            <AppText variant="micro" color={theme.textSecondary}>{metric.periodCount} периода</AppText>
                          </View>
                        ) : null}
                      </View>
                      <AppText variant="caption" color={theme.textMuted} numberOfLines={1}>
                        {getModeLabel(metric.mode)} · {formatModeDetail(metric)}
                      </AppText>
                      <AppText variant="caption" color={theme.textMuted}>
                        {metric.latestEntryAt ? `Обновлено ${formatRelativeDate(metric.latestEntryAt)}` : 'Ожидает первой записи'}
                        {metric.activePeriodStartedAt ? ` · с ${formatDate(metric.activePeriodStartedAt, { day: 'numeric', month: 'short' })}` : ''}
                      </AppText>
                    </View>
                    <View style={styles.metricValueBox}>
                      <AppText variant="label" color={theme.textPrimary} numeric numberOfLines={1}>
                        {formatScaledValue(metric.latestValueScaled, metric)}
                      </AppText>
                      <ChevronRight color={theme.iconMuted} size={17} />
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.emptyIcon, { backgroundColor: theme.surfaceAccent }]}>
              <Gauge color={theme.iconMuted} size={27} />
            </View>
            <AppText variant="cardTitle" color={theme.textPrimary}>
              {search || filter !== 'all' ? 'Ничего не найдено' : 'Начни вести свой учёт'}
            </AppText>
            <AppText variant="bodySmall" color={theme.textMuted} style={styles.emptyDescription}>
              {search || filter !== 'all'
                ? 'Попробуй изменить запрос или фильтр.'
                : 'Добавь счётчик воды, учёт расходов или измерение температуры. История будет храниться на устройстве.'}
            </AppText>
            {!search && filter === 'all' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/metrics/create')}
                style={[styles.createCta, { backgroundColor: theme.primary }]}
              >
                <Plus color={theme.textOnAccent} size={18} />
                <AppText variant="label" color={theme.textOnAccent}>Создать первый показатель</AppText>
              </Pressable>
            ) : null}
          </View>
        )}

        <View style={[styles.infoCard, { backgroundColor: theme.surfaceAccent }]}>
          <View style={[styles.infoIcon, { backgroundColor: theme.surface }]}>
            <Activity color={theme.textSecondary} size={18} />
          </View>
          <View style={styles.infoCopy}>
            <AppText variant="label" color={theme.textPrimary}>История не обнуляется</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              При переезде или замене счётчика начни новый период. Предыдущие показания останутся доступны отдельно.
            </AppText>
          </View>
          <ArrowRight color={theme.iconMuted} size={16} />
        </View>
      </ScrollView>
    );

  const screenContent = Platform.OS === 'ios' ? scrollContent : (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      {scrollContent}
    </SafeAreaView>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Центр показателей',
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Добавить показатель"
              onPress={() => router.push('/metrics/create')}
              hitSlop={10}
              style={styles.headerAction}
            >
              <Plus color={theme.primary} size={23} />
            </Pressable>
          ),
        }}
      />
      {screenContent}

      {conflictsOpen ? (
        <MetricsConflictsModal
          visible
          theme={theme}
          conflicts={syncConflicts}
          onClose={() => setConflictsOpen(false)}
          onResolve={async (id, choice) => {
            await resolveConflict(id, choice);
            await Promise.all([refreshConflicts(), refresh()]);
          }}
        />
      ) : null}
      {moveOpen ? (
        <RelocationModal
          key="relocation"
          visible
          db={db}
          userId={userId}
          syncNow={syncNow}
          theme={theme}
          metrics={metrics}
          onClose={() => setMoveOpen(false)}
          onCompleted={() => {
            setMoveOpen(false);
            void refresh();
          }}
        />
      ) : null}
    </>
  );
}

type ModalProps = {
  visible: boolean;
  theme: ThemeColors;
  onClose: () => void;
};

function MetricsConflictsModal({
  visible,
  theme,
  conflicts,
  onClose,
  onResolve,
}: {
  visible: boolean;
  theme: ThemeColors;
  conflicts: MetricsSyncConflict[];
  onClose: () => void;
  onResolve: (id: number, choice: 'keep_local' | 'use_server') => Promise<void>;
}) {
  const [resolvingId, setResolvingId] = useState<number | null>(null);

  const resolve = async (id: number, choice: 'keep_local' | 'use_server') => {
    setResolvingId(id);
    try {
      await onResolve(id, choice);
    } catch (error) {
      Alert.alert(
        'Не удалось разрешить изменение',
        error instanceof Error ? error.message : 'Попробуйте ещё раз.',
      );
    } finally {
      setResolvingId(null);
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
                <AppText variant="sectionTitle" color={theme.textPrimary}>Синхронизация</AppText>
                <AppText variant="caption" color={theme.textMuted}>Выбери, какую версию оставить</AppText>
              </View>
              <Pressable onPress={onClose} style={[styles.closeButton, { backgroundColor: theme.surface }]}>
                <X size={18} color={theme.textSecondary} />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            {conflicts.length === 0 ? (
              <AppText variant="bodySmall" color={theme.textMuted}>Все изменения обработаны.</AppText>
            ) : conflicts.map((item) => {
              const typeLabel = item.entity_type === 'metric'
                ? 'Показатель'
                : item.entity_type === 'period'
                  ? 'Период'
                  : 'Запись';
              return (
                <View
                  key={item.id}
                  style={[styles.conflictCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <View style={styles.conflictHeading}>
                    <AppText variant="label" color={theme.textPrimary}>{typeLabel}</AppText>
                    <AppText variant="micro" color={theme.textMuted}>{item.entity_id}</AppText>
                  </View>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {item.last_error || 'Изменение не удалось синхронизировать.'}
                  </AppText>
                  <View style={styles.conflictActions}>
                    <Pressable
                      disabled={resolvingId !== null}
                      onPress={() => void resolve(item.id, 'keep_local')}
                      style={[styles.conflictButton, { backgroundColor: theme.surfaceAccent, opacity: resolvingId !== null ? 0.5 : 1 }]}
                    >
                      <AppText variant="caption" color={theme.textPrimary}>Оставить локальную</AppText>
                    </Pressable>
                    <Pressable
                      disabled={resolvingId !== null}
                      onPress={() => void resolve(item.id, 'use_server')}
                      style={[styles.conflictButton, { backgroundColor: theme.primary, opacity: resolvingId !== null ? 0.5 : 1 }]}
                    >
                      <AppText variant="caption" color={theme.textOnAccent}>Использовать серверную</AppText>
                    </Pressable>
                  </View>
                  {resolvingId === item.id ? <ActivityIndicator color={theme.primary} /> : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function RelocationModal({
  visible,
  theme,
  metrics,
  db,
  userId,
  syncNow,
  onClose,
  onCompleted,
}: ModalProps & {
  metrics: MetricSummary[];
  db: SQLiteDatabase;
  userId: string;
  syncNow: () => Promise<void>;
  onCompleted: () => void;
}) {
  const activeMetrics = Array.isArray(metrics)
    ? metrics.filter((metric) => metric.activePeriodId)
    : [];
  const [selectedIds, setSelectedIds] = useState<string[]>(() => activeMetrics.map((metric) => metric.id));
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [closingValues, setClosingValues] = useState<Record<string, string>>({});
  const [openingValues, setOpeningValues] = useState<Record<string, string>>({});
  const [meterSerialNumbers, setMeterSerialNumbers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggle = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };

  const performMove = async () => {
    setSaving(true);
    setError(null);
    try {
      await startGroupMetricPeriod(db, userId, {
        metricIds: selectedIds,
        reason: 'relocation',
        locationLabel: location.trim(),
        closingValues,
        openingValues,
        meterSerialNumbers,
        note: note.trim() || 'Переезд',
      });
      setLocation('');
      setNote('');
      void syncNow();
      onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось перенести учёт.');
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    if (!location.trim()) {
      setError('Укажи новый адрес или название объекта.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Выбери хотя бы один показатель.');
      return;
    }
    Alert.alert(
      'Завершить текущие периоды?',
      `Для ${selectedIds.length} показателей будут закрыты текущие периоды и созданы новые для объекта «${location.trim()}». Заполненные финальные и начальные значения сохранятся; пустые останутся неизвестными.`,
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Начать новые периоды', style: 'destructive', onPress: () => void performMove() },
      ],
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.modalBackdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.modalSheet, { backgroundColor: theme.background }]}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHandle} />
            <View style={styles.modalTitleRow}>
              <View style={styles.modalTitleCopy}>
                <AppText variant="sectionTitle" color={theme.textPrimary}>Переезд</AppText>
                <AppText variant="caption" color={theme.textMuted}>Заверши старые периоды и начни новые</AppText>
              </View>
              <Pressable onPress={onClose} hitSlop={10} style={[styles.closeButton, { backgroundColor: theme.surface }]}>
                <X size={18} color={theme.textSecondary} />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <FormField label="Новый адрес или объект" theme={theme}>
              <TextInput
                value={location}
                onChangeText={setLocation}
                placeholder="Например, Королёва, 24/2"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
              />
            </FormField>
            <AppText variant="label" color={theme.textSecondary}>Какие показатели перенести?</AppText>
            <View style={[styles.selectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {activeMetrics.length === 0 ? (
                <AppText variant="caption" color={theme.textMuted}>Нет показателей с активным периодом.</AppText>
              ) : activeMetrics.map((metric, index) => {
                const checked = selectedIds.includes(metric.id);
                const Icon = getMetricIcon(metric.icon);
                return (
                  <View key={metric.id}>
                    {index > 0 ? <View style={[styles.separator, { backgroundColor: theme.border }]} /> : null}
                    <Pressable onPress={() => toggle(metric.id)} style={styles.selectionRow}>
                      <View style={[styles.checkBox, { borderColor: checked ? theme.primary : theme.border, backgroundColor: checked ? theme.primary : 'transparent' }]}>
                        {checked ? <Check color={theme.textOnAccent} size={13} /> : null}
                      </View>
                      <Icon color={theme.iconMuted} size={18} />
                      <View style={styles.selectionText}>
                        <AppText variant="bodySmall" color={theme.textPrimary}>{metric.name}</AppText>
                        <AppText variant="caption" color={theme.textMuted}>
                          {getModeLabel(metric.mode)} · сейчас {formatScaledValue(metric.latestValueScaled, metric)}
                        </AppText>
                      </View>
                    </Pressable>
                    {checked && metric.mode !== 'event' ? (
                      <View style={styles.moveValues}>
                        <View style={styles.flexField}>
                          <AppText variant="micro" color={theme.textMuted}>ФИНАЛЬНОЕ</AppText>
                          <TextInput
                            value={closingValues[metric.id] ?? ''}
                            onChangeText={(value) => setClosingValues((current) => ({ ...current, [metric.id]: value }))}
                            placeholder="Необязательно"
                            keyboardType="decimal-pad"
                            placeholderTextColor={theme.textMuted}
                            style={[styles.compactInput, { color: theme.textPrimary, backgroundColor: theme.background, borderColor: theme.border }]}
                          />
                        </View>
                        <View style={styles.flexField}>
                          <AppText variant="micro" color={theme.textMuted}>НАЧАЛЬНОЕ</AppText>
                          <TextInput
                            value={openingValues[metric.id] ?? ''}
                            onChangeText={(value) => setOpeningValues((current) => ({ ...current, [metric.id]: value }))}
                            placeholder="Необязательно"
                            keyboardType="decimal-pad"
                            placeholderTextColor={theme.textMuted}
                            style={[styles.compactInput, { color: theme.textPrimary, backgroundColor: theme.background, borderColor: theme.border }]}
                          />
                        </View>
                      </View>
                    ) : null}
                    {checked && metric.mode === 'counter' ? (
                      <View style={styles.serialInputWrap}>
                        <TextInput
                          value={meterSerialNumbers[metric.id] ?? ''}
                          onChangeText={(value) => setMeterSerialNumbers((current) => ({ ...current, [metric.id]: value }))}
                          placeholder="Номер нового счётчика (необязательно)"
                          placeholderTextColor={theme.textMuted}
                          style={[styles.compactInput, { color: theme.textPrimary, backgroundColor: theme.background, borderColor: theme.border }]}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
            <AppText variant="caption" color={theme.textMuted}>
              Последние показания останутся в прежних периодах. Новые периоды начнутся с указанной даты, а первые показания можно будет внести отдельно.
            </AppText>
            <FormField label="Комментарий (необязательно)" theme={theme}>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Например, переезд 30 ноября"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
              />
            </FormField>
            {error ? <AppText variant="caption" color={theme.error}>{error}</AppText> : null}
            <Pressable
              accessibilityRole="button"
              disabled={saving || selectedIds.length === 0}
              onPress={submit}
              style={[styles.submitButton, { backgroundColor: theme.primary, opacity: saving || selectedIds.length === 0 ? 0.55 : 1 }]}
            >
              {saving ? <ActivityIndicator color={theme.textOnAccent} /> : <Home color={theme.textOnAccent} size={18} />}
              <AppText variant="button" color={theme.textOnAccent}>Начать новые периоды</AppText>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function FormField({
  label,
  theme,
  children,
}: {
  label: string;
  theme: ThemeColors;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <AppText variant="label" color={theme.textSecondary}>{label}</AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    gap: 20,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 24,
  },
  headerAction: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overviewRow: { flexDirection: 'row', gap: 9 },
  overviewCard: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 2,
  },
  searchBox: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, paddingVertical: 11 },
  filters: { gap: 8, paddingRight: 12 },
  filterChip: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  textAction: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7 },
  listCard: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 13 },
  metricItem: {
    minHeight: 86,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
  },
  pressed: { opacity: 0.7 },
  metricIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricMain: { flex: 1, minWidth: 0, gap: 3 },
  metricNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metricName: { flexShrink: 1 },
  periodCount: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  metricValueBox: { alignItems: 'flex-end', gap: 5, maxWidth: '36%' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 53 },
  stateBox: { minHeight: 170, alignItems: 'center', justifyContent: 'center', gap: 11 },
  emptyCard: {
    minHeight: 260,
    borderWidth: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyDescription: { textAlign: 'center', maxWidth: 290 },
  createCta: {
    minHeight: 46,
    borderRadius: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  retryButton: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16 },
  infoCard: { borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 11 },
  infoIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  conflictCard: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  conflictHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  conflictActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  conflictButton: {
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  infoCopy: { flex: 1, gap: 4 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  modalSheet: { maxHeight: '94%', minHeight: '52%', borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden' },
  modalHeader: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, gap: 12 },
  modalHandle: { width: 38, height: 5, borderRadius: 3, backgroundColor: '#777777', alignSelf: 'center', opacity: 0.45 },
  modalTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  modalTitleCopy: { flex: 1, gap: 3 },
  closeButton: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modalContent: { paddingHorizontal: 20, paddingBottom: 34, gap: 15 },
  modeGrid: { flexDirection: 'row', gap: 8 },
  modeOption: { flex: 1, minHeight: 76, borderRadius: 14, borderWidth: 1, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 6 },
  field: { gap: 7 },
  optionRow: { flexDirection: 'row', gap: 9 },
  iconChoice: { flex: 1, height: 45, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  colorChoice: { width: 43, height: 39, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  colorSwatch: { width: 19, height: 19, borderRadius: 7 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, fontSize: 15 },
  twoFields: { flexDirection: 'row', gap: 10 },
  flexField: { flex: 1, minWidth: 0 },
  precisionRow: { minHeight: 46, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 3 },
  precisionOption: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  submitButton: { minHeight: 50, borderRadius: 15, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  selectionCard: { borderWidth: 1, borderRadius: 15, paddingHorizontal: 12 },
  selectionRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10 },
  moveValues: { flexDirection: 'row', gap: 8, paddingLeft: 48, paddingBottom: 8 },
  serialInputWrap: { paddingLeft: 48, paddingBottom: 10 },
  compactInput: { minHeight: 39, borderWidth: 1, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 7, fontSize: 13 },
  selectionText: { flex: 1, gap: 2 },
  checkBox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
