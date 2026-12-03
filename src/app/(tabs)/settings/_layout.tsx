import { Stack } from 'expo-router';
import { Platform, useColorScheme } from 'react-native';
import { themes } from '../../../../theme/colors';

export default function SettingsLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;

  const androidHeaderOptions =
    Platform.OS === 'android'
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
        headerBackButtonDisplayMode: 'minimal',
        headerTitleStyle: {
          color: theme.textPrimary,
          fontSize: 17,
          fontWeight: '600',
        },
        headerUserInterfaceStyle:
          Platform.OS === 'ios'
            ? colorScheme === 'dark'
              ? 'dark'
              : 'light'
            : undefined,
        contentStyle: { backgroundColor: theme.background },
        ...androidHeaderOptions,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen
        name="profile"
        options={{
          title: 'Мой профиль',
          headerTintColor: theme.primary,
        }}
      />
      <Stack.Screen
        name="placeholder"
        options={{
          title: 'Настройки',
          headerTintColor: theme.primary,
        }}
      />
    </Stack>
  );
}
