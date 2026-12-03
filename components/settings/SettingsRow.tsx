import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, useColorScheme, View } from 'react-native';
import { themes } from '../../theme/colors';
import { AppText } from '../Typography';
import { SettingsIcon } from './SettingsIcon';
import type { SettingsItem } from './settingsConfig';

type Props = {
  item: SettingsItem;
  onPress: () => void;
  showDivider?: boolean;
};

export function SettingsRow({ item, onPress, showDivider = false }: Props) {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.title}
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: theme.surfaceAccent },
        ]}
      >
        <SettingsIcon
          icon={item.icon}
          lightColor={theme.surfaceAccent}
          darkColor={theme.border}
          iconColor={theme.primary}
        />
        <View style={styles.copy}>
          <AppText variant="cardTitle" color={theme.textPrimary}>{item.title}</AppText>
          {item.description ? (
            <AppText variant="caption" color={theme.textMuted} numberOfLines={1}>
              {item.description}
            </AppText>
          ) : null}
        </View>
        <ChevronRight color={theme.iconMuted} size={20} strokeWidth={2} />
      </Pressable>
      {showDivider ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  copy: {
    flex: 1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 74,
  },
});

