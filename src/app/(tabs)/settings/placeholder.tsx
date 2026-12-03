import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { AppText } from '../../../../components/Typography';
import { settingsGroups } from '../../../../components/settings/settingsConfig';
import { themes } from '../../../../theme/colors';

export default function SettingsPlaceholderScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const { settingId } = useLocalSearchParams<{ settingId?: string }>();
  const item = settingsGroups
    .flatMap((group) => group.items)
    .find((candidate) => candidate.id === settingId);

  return (
    <>
      <Stack.Screen
        options={{
          title: item?.title ?? 'Настройки',
          headerTransparent: false,
        }}
      />
      <View style={styles.container}>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <AppText variant="sectionTitle" color={theme.textPrimary}>
            {item?.title ?? 'Настройки'}
          </AppText>
          {item?.description ? (
            <AppText
              variant="bodySmall"
              color={theme.textSecondary}
              style={styles.description}
            >
              {item.description}
            </AppText>
          ) : null}
          <AppText
            variant="bodySmall"
            color={theme.textMuted}
            style={styles.status}
          >
            Раздел пока в разработке
          </AppText>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  card: {
    borderRadius: 18,
    padding: 18,
  },
  description: {
    marginTop: 8,
  },
  status: {
    marginTop: 20,
  },
});
