import { Armchair, House, Moon } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ThemeColors } from '../../theme/colors';
import { AppText } from '../Typography';
import type { QuickScenario, ScenarioIcon } from './types';

type QuickScenariosProps = {
  theme: ThemeColors;
  scenarios: readonly QuickScenario[];
  activeScenarioId: string | null;
  onSelectScenario: (scenarioId: string) => void;
  onShowAll: () => void;
};

const ICONS = {
  chair: Armchair,
  house: House,
  moon: Moon,
} satisfies Record<ScenarioIcon, LucideIcon>;

export function QuickScenarios({
  theme,
  scenarios,
  activeScenarioId,
  onSelectScenario,
  onShowAll,
}: QuickScenariosProps) {
  return (
    <View style={styles.section}>
      <View style={styles.titleRow}>
        <AppText variant="sectionTitle" color={theme.textPrimary}>
          Сценарии
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Показать все сценарии"
          onPress={onShowAll}
          hitSlop={8}
        >
          <AppText variant="bodySmall" color={theme.textSecondary}>
            Все
          </AppText>
        </Pressable>
      </View>

      <View style={styles.actions}>
        {scenarios.map((scenario) => {
          const ScenarioIcon = ICONS[scenario.icon];
          const isActive = activeScenarioId === scenario.id;
          const backgroundColor = isActive ? theme.primary : theme.surface;
          const borderColor = isActive ? theme.primary : theme.border;

          return (
            <Pressable
              key={scenario.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              onPress={() => onSelectScenario(scenario.id)}
              style={[
                styles.action,
                {
                  backgroundColor,
                  borderColor,
                },
              ]}
            >
              <ScenarioIcon
                color={isActive ? theme.background : theme.iconMuted}
                size={20}
                strokeWidth={2}
              />
              <AppText
                variant="button"
                color={isActive ? theme.background : theme.textPrimary}
                style={styles.actionLabel}
              >
                {scenario.title}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    width: '100%',
    height: 80,
  },
  titleRow: {
    height: 22,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actions: {
    height: 46,
    width: '100%',
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
  },
  action: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  actionLabel: {
    lineHeight: 16,
  },
});
