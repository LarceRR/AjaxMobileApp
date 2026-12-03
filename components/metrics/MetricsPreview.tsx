import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ChevronRight,
  Gauge,
  Plus,
} from 'lucide-react-native';
import type { ThemeColors } from '../../theme/colors';
import { AppText } from '../Typography';
import { getMetricSummaries } from '../../features/metrics/metricsRepository';
import { formatScaledValue, formatRelativeDate } from '../../features/metrics/metricsUtils';
import type { MetricSummary } from '../../features/metrics/types';
import { getMetricIcon, getMetricTint } from '../../features/metrics/metricAppearance';
import { useAuth } from '../../features/auth/AuthProvider';

type MetricsPreviewProps = {
  theme: ThemeColors;
};

export function MetricsPreview({ theme }: MetricsPreviewProps) {
  const db = useSQLiteContext();
  const router = useRouter();
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<MetricSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setMetrics([]);
      setLoading(false);
      return;
    }
    try {
      const result = await getMetricSummaries(db, user.id, { limit: 3 });
      setMetrics(result);
    } catch {
      setMetrics([]);
    } finally {
      setLoading(false);
    }
  }, [db, user]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.heading}>
          <AppText variant="sectionTitle" color={theme.textPrimary}>
            Показатели
          </AppText>
          <AppText variant="caption" color={theme.textMuted}>
            Последние изменения
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Открыть центр показателей"
          onPress={() => router.push('/metrics')}
          hitSlop={8}
          style={styles.allButton}
        >
          <AppText variant="label" color={theme.textSecondary}>Все</AppText>
          <ChevronRight color={theme.textSecondary} size={16} />
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={theme.primary} />
          </View>
        ) : metrics.length > 0 ? (
          metrics.map((metric, index) => {
            const MetricIcon = getMetricIcon(metric.icon);
            const tint = getMetricTint(metric.color, theme);
            return (
              <View key={metric.id}>
                {index > 0 ? <View style={[styles.separator, { backgroundColor: theme.border }]} /> : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push(`/metrics/${metric.id}`)}
                  style={({ pressed }) => [styles.metricRow, pressed && styles.pressed]}
                >
                  <View style={[styles.iconBox, { backgroundColor: theme.surfaceAccent }]}>
                    <MetricIcon color={tint} size={19} strokeWidth={2} />
                  </View>
                  <View style={styles.metricInfo}>
                    <AppText variant="bodySmall" color={theme.textPrimary} numberOfLines={1}>
                      {metric.name}
                    </AppText>
                    <AppText variant="caption" color={theme.textMuted} numberOfLines={1}>
                      {metric.activeLocationLabel || formatRelativeDate(metric.latestEntryAt)}
                    </AppText>
                  </View>
                  <View style={styles.valueColumn}>
                    <AppText variant="label" color={theme.textPrimary} numeric numberOfLines={1}>
                      {formatScaledValue(metric.latestValueScaled, metric)}
                    </AppText>
                    <AppText variant="caption" color={theme.textMuted}>
                      {metric.latestEntryAt ? formatRelativeDate(metric.latestEntryAt) : 'Нет записей'}
                    </AppText>
                  </View>
                  <ChevronRight size={16} color={theme.iconMuted} />
                </Pressable>
              </View>
            );
          })
        ) : (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: theme.surfaceAccent }]}>
              <Gauge size={20} color={theme.iconMuted} />
            </View>
            <View style={styles.emptyCopy}>
              <AppText variant="bodySmall" color={theme.textPrimary}>Пока ничего не отслеживается</AppText>
              <AppText variant="caption" color={theme.textMuted}>
                Добавь счётчик, измерение или журнал расходов
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Добавить показатель"
              onPress={() => router.push('/metrics')}
              style={[styles.addButton, { backgroundColor: theme.primary }]}
            >
              <Plus color={theme.textOnAccent} size={18} />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
    width: '100%',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: {
    gap: 3,
  },
  allButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingVertical: 6,
    paddingLeft: 8,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
  },
  loading: {
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
  },
  pressed: {
    opacity: 0.72,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricInfo: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  valueColumn: {
    alignItems: 'flex-end',
    maxWidth: '38%',
    minWidth: 76,
    gap: 3,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 49,
  },
  empty: {
    minHeight: 90,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 14,
  },
  emptyIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCopy: {
    flex: 1,
    gap: 3,
  },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
