import {
  StyleSheet,
  Text,
  type ColorValue,
  type TextProps,
  type TextStyle,
  type StyleProp,
} from 'react-native';

export const typographyStyles = StyleSheet.create({
  display: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '400',
    letterSpacing: -0.5,
  },
  screenTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  sectionTitle: {
    fontSize: 20,
    lineHeight: 22,
    fontWeight: '600',
  },
  cardTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
  },
  body: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '400',
  },
  bodySmall: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400',
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
  },
  micro: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '500',
  },
  metric: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  metricLarge: {
    fontSize: 36,
    lineHeight: 43,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  button: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
  },
  tabLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '500',
  },
});

export type TypographyVariant = keyof typeof typographyStyles;

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  color?: ColorValue;
  numeric?: boolean;
  style?: StyleProp<TextStyle>;
};

export function AppText({
  variant = 'body',
  color,
  numeric = false,
  allowFontScaling = true,
  style,
  ...textProps
}: AppTextProps) {
  return (
    <Text
      {...textProps}
      allowFontScaling={allowFontScaling}
      style={[
        typographyStyles[variant],
        numeric ? { fontVariant: ['tabular-nums'] } : undefined,
        color === undefined ? undefined : { color },
        style,
      ]}
    />
  );
}
