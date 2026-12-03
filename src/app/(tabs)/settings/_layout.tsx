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
        headerTintColor: theme.primary,
        headerTitleStyle: {
          color: theme.textPrimary,
          fontSize: 17,
          fontWeight: '600',
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.background },
        ...androidHeaderOptions,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          headerTransparent: Platform.OS === 'ios',
        }}
      />
      <Stack.Screen
        name="profile"
        options={{
          title: 'Мой профиль',
          headerTransparent: false,
          headerStyle: { backgroundColor: theme.background },
        }}
      />
      <Stack.Screen
        name="placeholder"
        options={{
          title: 'Настройки',
          headerTransparent: false,
          headerStyle: { backgroundColor: theme.background },
        }}
      />
    </Stack>
  );
}
