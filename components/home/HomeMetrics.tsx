import { Droplets, Thermometer, Zap } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ThemeColors } from '../../theme/colors';
import { AppText } from '../Typography';
import type { HomeMetric, HomeMetricIcon } from './types';

type HomeMetricsProps = {
  theme: ThemeColors;
  metrics: readonly HomeMetric[];
  selectedMetricId: string | null;
  onSelectMetric: (metricId: string) => void;
};

const ICONS = {
  temperature: Thermometer,
  humidity: Droplets,
  energy: Zap,
} satisfies Record<HomeMetricIcon, LucideIcon>;

export function HomeMetrics({
  theme,
  metrics,
  selectedMetricId,
  onSelectMetric,
}: HomeMetricsProps) {
  return (
    <View style={styles.row}>
      {metrics.map((metric) => {
        const MetricIcon = ICONS[metric.icon];
        const selected = metric.id === selectedMetricId;

        return (
          <Pressable
            key={metric.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onSelectMetric(metric.id)}
            style={[
              styles.metric,
              {
                backgroundColor: selected
                  ? theme.primary
                  : theme.surface,
                borderColor: selected ? theme.primary : theme.border,
                borderWidth: selected ? 0 : 1,
              },
            ]}
          >
            <View style={styles.valueRow}>
              <AppText
                variant="metric"
                color={selected ? theme.background : theme.textPrimary}
                numeric
                style={styles.metricValue}
              >
                {metric.value}
              </AppText>
              <MetricIcon
                color={selected ? theme.background : theme.textSubtle}
                size={18}
                strokeWidth={2}
              />
            </View>
            <AppText
              variant="bodySmall"
              color={selected ? theme.surfaceAccent : theme.textSecondary}
              numberOfLines={1}
              style={styles.metricLabel}
            >
              {metric.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 82,
    width: '100%',
    flexDirection: 'row',
    gap: 8,
  },
  metric: {
    flex: 1,
    minWidth: 0,
    height: 82,
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  valueRow: {
    height: 27,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  metricValue: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '500',
  },
  metricLabel: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '400',
  },
});
