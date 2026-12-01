import { useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { themes } from '../../theme/colors';
import { ChartCenter } from '../chart';
import { HomeDevices } from './HomeDevices';
import { MetricsPreview } from '../metrics/MetricsPreview';
import { HomeMetrics } from './HomeMetrics';
import { HomeStatus } from './HomeStatus';
import { QuickScenarios } from './QuickScenarios';
import {
  buildMetricHourly,
  HOME_METRICS,
  INITIAL_HOME_DEVICES,
  METRIC_CHART_YEAR,
  METRIC_YEAR_DAILY,
  QUICK_SCENARIOS,
  ROOM_FILTERS,
} from './homeMocks';
import type { HomeDevice, HomeMetric, RoomFilter } from './types';

export default function HomeScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<RoomFilter>('Все');
  const [devices, setDevices] = useState<readonly HomeDevice[]>(
    INITIAL_HOME_DEVICES,
  );
  const [selectedMetricId, setSelectedMetricId] = useState<string | null>(
    null,
  );

  const selectedMetric = HOME_METRICS.find(
    (metric) => metric.id === selectedMetricId,
  );

  const toggleMetric = (metricId: string) => {
    setSelectedMetricId((current) => (current === metricId ? null : metricId));
  };

  const toggleScenario = (scenarioId: string) => {
    setActiveScenarioId((current) =>
      current === scenarioId ? null : scenarioId,
    );
  };

  const toggleDevice = (deviceId: string) => {    setDevices((currentDevices) =>
      currentDevices.map((device) => {
        if (device.id !== deviceId) return device;

        const enabled = !device.enabled;
        return {
          ...device,
          enabled,
          detail: enabled ? getEnabledDetail(device.id) : 'Выключен',
        };
      }),
    );
  };

  const content = (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior={
        Platform.OS === 'ios' ? 'automatic' : 'never'
      }
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.statusSection}>
        <HomeStatus theme={theme} onPress={() => undefined} />
        <HomeMetrics
          theme={theme}
          metrics={HOME_METRICS}
          selectedMetricId={selectedMetricId}
          onSelectMetric={toggleMetric}
        />
        {selectedMetric ? (
          <ChartCenter
            key={selectedMetric.id}
            theme={theme}
            title={selectedMetric.label}
            year={METRIC_CHART_YEAR}
            daily={METRIC_YEAR_DAILY[selectedMetric.icon]}
            formatValue={(value) => formatMetricValue(selectedMetric, value)}
            buildHourly={(dayIndex, dailyValue) =>
              buildMetricHourly(selectedMetric.id, dayIndex, dailyValue)
            }
          />
        ) : null}
      </View>

      <QuickScenarios
        theme={theme}
        scenarios={QUICK_SCENARIOS}
        activeScenarioId={activeScenarioId}
        onSelectScenario={toggleScenario}
        onShowAll={() => undefined}
      />

      <MetricsPreview theme={theme} />

      <HomeDevices
        theme={theme}
        devices={devices}
        roomFilters={ROOM_FILTERS}
        selectedRoom={selectedRoom}
        onSelectRoom={setSelectedRoom}
        onToggleDevice={toggleDevice}
        onAddDevice={() => undefined}
      />
    </ScrollView>
  );

  if (Platform.OS === 'ios') return content;

  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      {content}
    </SafeAreaView>
  );
}

function formatMetricValue(metric: HomeMetric, value: number): string {
  const digits = metric.icon === 'humidity' ? 0 : 1;
  const formatted = value.toLocaleString('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

  if (metric.icon === 'temperature') return `${formatted}°`;
  if (metric.icon === 'humidity') return `${formatted}%`;
  return `${formatted} кВт·ч`;
}

function getEnabledDetail(deviceId: string): string {
  switch (deviceId) {
    case 'main-light':
      return 'Вкл. · яркость 80%';
    case 'climate':
      return '22° · авто';
    case 'purifier':
      return 'Вкл. · тихий режим';
    case 'coffee':
      return 'Вкл. · эспрессо';
    default:
      return 'Включён';
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: 32,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
  },
  statusSection: {
    width: '100%',
    gap: 8,
  },
});
