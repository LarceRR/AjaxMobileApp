import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ThemeColors } from '../../theme/colors';
import { AjaxCatLogo } from '../AjaxInteractiveLogo';
import { AppText } from '../Typography';

type HomeStatusProps = {
  theme: ThemeColors;
  onPress: () => void;
};

export function HomeStatus({ theme, onPress }: HomeStatusProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Дом в безопасности. Дверь закрыта, протечек нет"
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
        },
      ]}
    >
      <AjaxCatLogo
        size={50}
        initialEmotion="happy"
        accessibilityLabel="Дом в безопасности"
      />

      <View style={styles.copy}>
        <AppText
          variant="cardTitle"
          color={theme.textPrimary}
          style={styles.statusTitle}
        >
          Дом в безопасности
        </AppText>
        <AppText
          variant="bodySmall"
          color={theme.textSecondary}
          style={styles.statusDetail}
        >
          Дверь закрыта · протечек нет
        </AppText>
      </View>

      <ChevronRight
        color={theme.textMuted}
        size={18}
        strokeWidth={2}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 70,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  statusTitle: {
    lineHeight: 20,
  },
  statusDetail: {
    fontSize: 14,
    lineHeight: 14,
  },
});
