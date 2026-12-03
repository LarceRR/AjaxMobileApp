import { useEffect, useRef, useState, type ElementRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AjaxCatLogo, type AjaxCatLogoHandle } from '../../../components/AjaxInteractiveLogo';
import { AuthTextField } from '../../../components/auth/AuthTextField';
import { AppText } from '../../../components/Typography';
import { useAuth } from '../../../features/auth/AuthProvider';
import { themes } from '../../../theme/colors';

export default function LoginScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const { login, status, error } = useAuth();
  const logoRef = useRef<AjaxCatLogoHandle>(null);
  const passwordRef = useRef<ElementRef<typeof TextInput>>(null);
  const angerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    username?: string;
    password?: string;
  }>({});
  const submitting = status === 'authenticating';

  useEffect(() => {
    return () => {
      if (angerTimerRef.current) {
        clearTimeout(angerTimerRef.current);
      }
    };
  }, []);

  function resetAngerTimer() {
    if (angerTimerRef.current) {
      clearTimeout(angerTimerRef.current);
      angerTimerRef.current = null;
    }
  }

  function showAngerForError() {
    resetAngerTimer();
    logoRef.current?.setEmotion('angry');
    angerTimerRef.current = setTimeout(() => {
      logoRef.current?.setEmotion('neutral');
      angerTimerRef.current = null;
    }, 5000);
  }

  function clearFieldError(field: 'username' | 'password') {
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  async function submit() {
    const nextErrors: { username?: string; password?: string } = {};
    if (!username.trim()) nextErrors.username = 'Введите имя пользователя.';
    else if (username.trim().length < 3 || username.trim().length > 64) {
      nextErrors.username = 'Имя пользователя должно содержать от 3 до 64 символов.';
    }
    if (!password) nextErrors.password = 'Введите пароль.';
    else if (password.length < 5 || password.length > 128) {
      nextErrors.password = 'Пароль должен содержать от 5 до 128 символов.';
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      showAngerForError();
      return;
    }

    resetAngerTimer();
    logoRef.current?.setEmotion('neutral');
    try {
      await login({ username: username.trim(), password });
      logoRef.current?.setEmotion('neutral');
      router.replace('/(tabs)/(home)');
    } catch {
      showAngerForError();
    }
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logoWrap}>
            <AjaxCatLogo ref={logoRef} size={120} initialEmotion="neutral" />
          </View>

          <View style={styles.heading}>
            <AppText variant="screenTitle" color={theme.textPrimary}>
              С возвращением
            </AppText>
            <AppText variant="bodySmall" color={theme.textSecondary}>
              Войдите в аккаунт, чтобы управлять Ajax
            </AppText>
          </View>

          <View style={styles.form}>
            <AuthTextField
              label="Имя пользователя"
              value={username}
              onChangeText={(value) => {
                setUsername(value);
                clearFieldError('username');
              }}
              placeholder="alex_01"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="username"
              autoComplete="username"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              error={fieldErrors.username}
              editable={!submitting}
            />

            <AuthTextField
              ref={passwordRef}
              label="Пароль"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                clearFieldError('password');
              }}
              placeholder="Минимум 5 символов"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              autoComplete="current-password"
              returnKeyType="done"
              onSubmitEditing={submit}
              error={fieldErrors.password}
              editable={!submitting}
              rightAction={{
                label: showPassword ? 'Скрыть' : 'Показать',
                onPress: () => setShowPassword((value) => !value),
              }}
            />

            {error ? (
              <View style={[styles.errorArea]}>
                <AppText variant="bodySmall" color={theme.error}>
                  {error}
                </AppText>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={submitting}
              onPress={submit}
              style={[
                styles.primaryButton,
                {
                  backgroundColor: submitting ? theme.primaryMuted : theme.primary,
                },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={theme.textOnAccent} />
              ) : (
                <AppText variant="button" color={theme.textOnAccent}>
                  Войти
                </AppText>
              )}
            </Pressable>

            <Pressable
              accessibilityRole="link"
              onPress={() => router.push('/(auth)/register')}
              style={styles.linkButton}
              disabled={submitting}
            >
              <AppText variant="bodySmall" color={theme.textSecondary}>
                Нет аккаунта?{' '}
                <AppText variant="bodySmall" color={theme.primary}>
                  Зарегистрироваться
                </AppText>
              </AppText>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  logoWrap: {
    alignItems: 'center',
    marginBottom: 12,
  },
  heading: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 28,
  },
  form: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    gap: 16,
  },
  errorArea: {
    borderRadius: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    paddingVertical: 12,
  },
  primaryButton: {
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkButton: {
    alignItems: 'center',
    paddingVertical: 8,
  },
});
