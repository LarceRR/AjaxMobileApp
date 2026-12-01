import { Stack } from 'expo-router';
import { Platform, useColorScheme } from 'react-native';
import { themes } from '../../../theme/colors';

export default function MetricsLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;

  const iosHeaderOptions = Platform.OS === 'ios'
    ? {
        headerLargeTitleEnabled: true,
        headerLargeTitleStyle: { color: theme.textPrimary },
      }
    : {};

  const androidHeaderOptions = Platform.OS === 'android'
    ? {
        headerStyle: { backgroundColor: theme.background },
        headerTitleAlign: 'left' as const,
        headerTitleStyle: {
          color: theme.textPrimary,
          fontSize: 28,
          fontWeight: '600' as const,
          letterSpacing: -0.3,
        },
      }
    : {};

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTintColor: theme.primary,
        headerTitleStyle: { color: theme.textPrimary },
        contentStyle: { backgroundColor: theme.background },
        ...iosHeaderOptions,
        ...androidHeaderOptions,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: 'Центр показателей',
          headerLargeTitleEnabled: Platform.OS === 'ios',
          headerLargeTitleStyle: { color: theme.textPrimary },
        }}
      />
      <Stack.Screen
        name="create"
        options={{
          title: 'Новый показатель',
          presentation: 'formSheet',
          sheetAllowedDetents: [0.68, 1],
          sheetInitialDetentIndex: 0,
          sheetGrabberVisible: Platform.OS === 'ios',
          sheetExpandsWhenScrolledToEdge: true,
          headerLargeTitleEnabled: Platform.OS === 'ios',
          headerLargeTitleStyle: { color: theme.textPrimary },
          contentStyle: { backgroundColor: theme.background },
        }}
      />
      <Stack.Screen
        name="[metricId]"
        options={{
          title: 'Показатель',
          headerLargeTitleEnabled: false,
          headerBackButtonDisplayMode: 'minimal',
          headerBackTitle: '',
        }}
      />
    </Stack>
  );
}
