import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View, type ColorValue } from 'react-native';

type Props = {
  icon: LucideIcon;
  size?: number;
  lightColor: ColorValue;
  darkColor: ColorValue;
  iconColor: ColorValue;
};

export function SettingsIcon({
  icon: Icon,
  size = 44,
  lightColor,
  darkColor,
  iconColor,
}: Props) {
  return (
    <View style={[styles.wrapper, { width: size, height: size, borderRadius: size * 0.29 }]}>
      <LinearGradient
        colors={[lightColor, darkColor]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Icon color={iconColor} size={size * 0.48} strokeWidth={2} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});

