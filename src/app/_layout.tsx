import {
  DarkTheme,
  DefaultTheme,
  SplashScreen,
  Stack,
  ThemeProvider,
} from 'expo-router';
import { useColorScheme } from 'react-native';
import { SQLiteProvider } from 'expo-sqlite';
import { migrateMetricsDb } from '../../features/metrics/metricsRepository';
import { themes } from '../../theme/colors';
import { AuthProvider, useAuth } from '../../features/auth/AuthProvider';
import { MetricsSyncProvider } from '../../features/metrics/MetricsSyncProvider';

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
  const baseNavigationTheme =
    colorScheme === 'dark' ? DarkTheme : DefaultTheme;

  // Native Stack uses the React Navigation theme for the native ScreenStack
  // container itself, not just for individual React Native screen content.
  // Keeping these colors aligned prevents the white surface from appearing
  // behind cards during interactive iOS back transitions.
  const navigationTheme = {
    ...baseNavigationTheme,
    colors: {
      ...baseNavigationTheme.colors,
      primary: theme.primary,
      background: theme.background,
      card: theme.surface,
      text: theme.textPrimary,
      border: theme.border,
      notification: theme.error,
    },
  };

  return (
    <ThemeProvider value={navigationTheme}>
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
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <SplashScreenController />
      <SQLiteProvider databaseName="ajaxapp.db" onInit={migrateMetricsDb}>
        <MetricsSyncProvider>
          <RootNavigator />
        </MetricsSyncProvider>
      </SQLiteProvider>
    </AuthProvider>
  );
}
