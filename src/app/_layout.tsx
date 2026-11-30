import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { migrateMetricsDb } from '../../features/metrics/metricsRepository';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="ajaxapp.db" onInit={migrateMetricsDb}>
      <Stack screenOptions={{ headerShown: false }} />
    </SQLiteProvider>
  );
}
