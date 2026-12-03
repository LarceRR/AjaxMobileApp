import { NativeTabs } from 'expo-router/native-tabs';
import { DynamicColorIOS, Platform, useColorScheme, View } from 'react-native';
import { themes, type ThemeColors } from '../../../theme/colors';

function platformColor(light: string, dark: string, fallback: string) {
  return Platform.OS === 'ios'
    ? DynamicColorIOS({ light, dark })
    : fallback;
}

function androidTabOptions(theme: ThemeColors) {
  if (Platform.OS !== 'android') return {};
  return {
    backgroundColor: theme.surface,
    rippleColor: theme.primaryMuted,
    indicatorColor: theme.surfaceAccent,
    labelVisibilityMode: 'labeled' as const,
  };
}

function useTabOptions() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const selectedColor = platformColor(
    themes.light.primary,
    themes.dark.primary,
    theme.primary,
  );
  const defaultColor = platformColor(
    themes.light.iconMuted,
    themes.dark.iconMuted,
    theme.iconMuted,
  );
  return {
    tintColor: selectedColor,
    iconColor: { default: defaultColor, selected: selectedColor },
    labelStyle: {
      default: {
        color: platformColor(
          themes.light.textMuted,
          themes.dark.textMuted,
          theme.textMuted,
        ),
      },
      selected: { color: selectedColor },
    },
    platform: androidTabOptions(theme),
  };
}

const TAB_TRIGGERS = [
  <NativeTabs.Trigger key="home" name="(home)">
    <NativeTabs.Trigger.Label>Главная</NativeTabs.Trigger.Label>
    <NativeTabs.Trigger.Icon
      sf={{ default: 'house', selected: 'house.fill' }}
      md={{ default: 'home', selected: 'home_filled' }}
    />
  </NativeTabs.Trigger>,
  <NativeTabs.Trigger key="rooms" name="rooms">
    <NativeTabs.Trigger.Label>Комнаты</NativeTabs.Trigger.Label>
    <NativeTabs.Trigger.Icon
      sf={{ default: 'square.grid.2x2', selected: 'square.grid.2x2.fill' }}
      md="grid_view"
    />
  </NativeTabs.Trigger>,
  <NativeTabs.Trigger key="scenarios" name="scenarios">
    <NativeTabs.Trigger.Label>Сценарии</NativeTabs.Trigger.Label>
    <NativeTabs.Trigger.Icon sf="sparkles" md="auto_awesome" />
  </NativeTabs.Trigger>,
  <NativeTabs.Trigger
    key="settings"
    name="settings"
    accessibilityLabel="Настройки пользователя"
  >
    <NativeTabs.Trigger.Label>Настройки</NativeTabs.Trigger.Label>
    <NativeTabs.Trigger.Icon
      src={require('../../../assets/user-avatar.png')}
      renderingMode="original"
    />
  </NativeTabs.Trigger>,
];

export default function TabLayout() {
  const options = useTabOptions();

  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <NativeTabs
        {...options.platform}
        tintColor={options.tintColor}
        iconColor={options.iconColor}
        labelStyle={options.labelStyle}
      >
        {TAB_TRIGGERS}
      </NativeTabs>
    </View>
  );
}
