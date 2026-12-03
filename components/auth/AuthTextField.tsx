import { forwardRef, type ElementRef } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  useColorScheme,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { themes } from '../../theme/colors';
import { AppText } from '../Typography';

type AuthTextFieldProps = TextInputProps & {
  label: string;
  error?: string;
  rightAction?: {
    label: string;
    onPress: () => void;
  };
  containerStyle?: ViewStyle;
};

export const AuthTextField = forwardRef<ElementRef<typeof TextInput>, AuthTextFieldProps>(
  function AuthTextField(
    { label, error, rightAction, containerStyle, style, ...props },
    ref,
  ) {
    const colorScheme = useColorScheme();
    const theme = colorScheme === 'dark' ? themes.dark : themes.light;

    return (
      <View style={[styles.container, containerStyle]}>
        <AppText variant="label" color={theme.textSecondary}>
          {label}
        </AppText>
        <View
          style={[
            styles.inputWrap,
            {
              backgroundColor: theme.surface,
              borderColor: error ? theme.error : theme.border,
            },
          ]}
        >
          <TextInput
            ref={ref}
            {...props}
            style={[
              styles.input,
              { color: theme.textPrimary },
              style,
            ]}
            placeholderTextColor={theme.textSubtle}
          />
          {rightAction ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={rightAction.label}
              onPress={rightAction.onPress}
              hitSlop={8}
              style={styles.action}
            >
              <AppText variant="bodySmall" color={theme.primary}>
                {rightAction.label}
              </AppText>
            </Pressable>
          ) : null}
        </View>
        {error ? (
          <AppText variant="caption" color={theme.error}>
            {error}
          </AppText>
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    gap: 7,
  },
  inputWrap: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  action: {
    paddingHorizontal: 14,
  },
});
