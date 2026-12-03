import { Stack } from 'expo-router';
import { Platform, useColorScheme } from 'react-native';
import { themes } from '../../../../theme/colors';

export default function SettingsLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;

  return (
    <Stack
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerTintColor: theme.primary,
        headerTitleStyle: { color: theme.textPrimary },
        headerStyle: { backgroundColor: theme.background },
        contentStyle: { backgroundColor: theme.background },
        headerBlurEffect: Platform.OS === 'ios' ? 'systemMaterial' : undefined,
        headerShadowVisible: false,
        headerLargeTitleEnabled: Platform.OS === 'ios',
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="profile" options={{ title: 'Мой профиль' }} />
      <Stack.Screen name="placeholder" options={{ title: 'Настройки' }} />
    </Stack>
  );
}
