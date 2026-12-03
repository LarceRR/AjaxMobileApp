import { SplashScreen, Stack } from 'expo-router';
import { useColorScheme } from 'react-native';
import { SQLiteProvider } from 'expo-sqlite';
import { migrateMetricsDb } from '../../features/metrics/metricsRepository';
import { themes } from '../../theme/colors';
import { AuthProvider, useAuth } from '../../features/auth/AuthProvider';

SplashScreen.preventAutoHideAsync();

function SplashScreenController() {
  const { status } = useAuth();
  if (status !== 'initializing') {
    void SplashScreen.hideAsync();
  }
  return null;
}

function RootNavigator() {
  const { status } = useAuth();
  const isAuthenticated = status === 'authenticated';
  const isInitializing = status === 'initializing';
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      <Stack.Protected
        guard={isInitializing || isAuthenticated}
        redirectTo="/(auth)/login"
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="devices" />
        <Stack.Screen name="metrics" />
      </Stack.Protected>
      <Stack.Protected
        guard={isInitializing || !isAuthenticated}
        redirectTo="/(tabs)/(home)"
      >
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <SplashScreenController />
      <SQLiteProvider databaseName="ajaxapp.db" onInit={migrateMetricsDb}>
        <RootNavigator />
      </SQLiteProvider>
    </AuthProvider>
  );
}
