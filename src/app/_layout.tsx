import { Stack } from 'expo-router';
import { useColorScheme } from 'react-native';
import { SQLiteProvider } from 'expo-sqlite';
import { migrateMetricsDb } from '../../features/metrics/metricsRepository';
import { themes } from '../../theme/colors';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;

  return (
    <SQLiteProvider databaseName="ajaxapp.db" onInit={migrateMetricsDb}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      />
    </SQLiteProvider>
  );
}
