import { View, StyleSheet } from 'react-native';
import { ColorPicker, Host } from '@expo/ui/swift-ui';
import { AppText } from '../Typography';
import type { MetricColorPickerProps } from './MetricColorPicker.types';

export default function MetricColorPicker({
  value,
  onChange,
  theme,
}: MetricColorPickerProps) {
  return (
    <View style={styles.container}>
      <View style={styles.previewRow}>
        <View
          style={[
            styles.previewSwatch,
            { backgroundColor: value, borderColor: theme.border },
          ]}
        />
        <View style={styles.previewText}>
          <AppText variant="label" color={theme.textPrimary}>
            Текущий цвет
          </AppText>
          <AppText variant="caption" color={theme.textMuted}>
            {value.toUpperCase()}
          </AppText>
        </View>
      </View>

      <Host style={styles.nativeHost}>
        <ColorPicker
          label="Выбрать цвет"
          selection={value}
          onSelectionChange={onChange}
          supportsOpacity={false}
        />
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 20,
    paddingTop: 8,
  },
  previewRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewSwatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
  },
  previewText: {
    flex: 1,
    gap: 2,
  },
  nativeHost: {
    minHeight: 70,
    alignSelf: 'stretch',
  },
});
