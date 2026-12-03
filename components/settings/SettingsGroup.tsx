import { StyleSheet, useColorScheme, View } from 'react-native';
import { themes } from '../../theme/colors';
import { AppText } from '../Typography';
import { SettingsRow } from './SettingsRow';
import type { SettingsGroup as SettingsGroupType } from './settingsConfig';

type Props = {
  group: SettingsGroupType;
  onPressItem: (item: SettingsGroupType['items'][number]) => void;
};

export function SettingsGroup({ group, onPressItem }: Props) {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;

  return (
    <View style={styles.section}>
      <AppText variant="label" color={theme.textMuted} style={styles.title}>
        {group.title}
      </AppText>
      <View style={[styles.container, { backgroundColor: theme.surface }]}>
        {group.items.map((item, index) => (
          <SettingsRow
            key={item.id}
            item={item}
            onPress={() => onPressItem(item)}
            showDivider={index < group.items.length - 1}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 20,
  },
  title: {
    marginBottom: 8,
    marginHorizontal: 16,
  },
  container: {
    borderRadius: 18,
    overflow: 'hidden',
  },
});
