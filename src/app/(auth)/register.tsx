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

type FieldErrors = {
  username?: string;
  displayName?: string;
  password?: string;
  confirmPassword?: string;
  email?: string;
};

export default function RegisterScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const { register, status, error } = useAuth();
  const logoRef = useRef<AjaxCatLogoHandle>(null);
  const displayNameRef = useRef<ElementRef<typeof TextInput>>(null);
  const passwordRef = useRef<ElementRef<typeof TextInput>>(null);
  const confirmPasswordRef = useRef<ElementRef<typeof TextInput>>(null);
  const emailRef = useRef<ElementRef<typeof TextInput>>(null);
  const angerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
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

  function clearFieldError(field: keyof FieldErrors) {
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  async function submit() {
    const nextErrors: FieldErrors = {};
    if (!username.trim()) nextErrors.username = 'Введите имя пользователя.';
    else if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(username.trim())) {
      nextErrors.username = 'Допустимы латинские буквы, цифры, точка, дефис и подчёркивание.';
    } else if (username.trim().length < 3 || username.trim().length > 64) {
      nextErrors.username = 'Имя пользователя должно содержать от 3 до 64 символов.';
    }
    if (!displayName.trim()) nextErrors.displayName = 'Введите имя профиля.';
    else if (displayName.trim().length > 120) {
      nextErrors.displayName = 'Имя профиля должно содержать не более 120 символов.';
    }
    if (!password) nextErrors.password = 'Введите пароль.';
    else if (password.length < 5 || password.length > 128) {
      nextErrors.password = 'Пароль должен содержать от 5 до 128 символов.';
    }
    if (!confirmPassword) nextErrors.confirmPassword = 'Повторите пароль.';
    else if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Пароли не совпадают.';
    }
    if (email.trim()) {
      if (email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        nextErrors.email = 'Введите корректный email.';
      }
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      showAngerForError();
      return;
    }

    resetAngerTimer();
    logoRef.current?.setEmotion('neutral');
    try {
      await register({
        username: username.trim(),
        displayName: displayName.trim(),
        password,
        email: email.trim() || undefined,
      });
      logoRef.current?.setEmotion('happy');
      resetAngerTimer();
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
            <AjaxCatLogo ref={logoRef} size={104} initialEmotion="neutral" />
          </View>

          <View style={styles.heading}>
            <AppText variant="screenTitle" color={theme.textPrimary}>
              Создать аккаунт
            </AppText>
            <AppText variant="bodySmall" color={theme.textSecondary}>
              Настройте профиль для вашего дома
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
              autoComplete="username-new"
              returnKeyType="next"
              onSubmitEditing={() => displayNameRef.current?.focus()}
              error={fieldErrors.username}
              editable={!submitting}
            />

            <AuthTextField
              ref={displayNameRef}
              label="Имя профиля"
              value={displayName}
              onChangeText={(value) => {
                setDisplayName(value);
                clearFieldError('displayName');
              }}
              placeholder="Alex Morgan"
              textContentType="name"
              autoComplete="name"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              error={fieldErrors.displayName}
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
              placeholder="От 5 до 128 символов"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              autoComplete="new-password"
              returnKeyType="next"
              onSubmitEditing={() => confirmPasswordRef.current?.focus()}
              error={fieldErrors.password}
              editable={!submitting}
              rightAction={{
                label: showPassword ? 'Скрыть' : 'Показать',
                onPress: () => setShowPassword((value) => !value),
              }}
            />

            <AuthTextField
              ref={confirmPasswordRef}
              label="Повторите пароль"
              value={confirmPassword}
              onChangeText={(value) => {
                setConfirmPassword(value);
                clearFieldError('confirmPassword');
              }}
              placeholder="Повторите пароль"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              autoComplete="new-password"
              returnKeyType="next"
              onSubmitEditing={() => emailRef.current?.focus()}
              error={fieldErrors.confirmPassword}
              editable={!submitting}
            />

            <AuthTextField
              ref={emailRef}
              label="Email, необязательно"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                clearFieldError('email');
              }}
              placeholder="alex@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              autoComplete="email"
              returnKeyType="done"
              onSubmitEditing={submit}
              error={fieldErrors.email}
              editable={!submitting}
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
                { backgroundColor: submitting ? theme.primaryMuted : theme.primary },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={theme.textOnAccent} />
              ) : (
                <AppText variant="button" color={theme.textOnAccent}>
                  Зарегистрироваться
                </AppText>
              )}
            </Pressable>

            <Pressable
              accessibilityRole="link"
              onPress={() => router.replace('/(auth)/login')}
              style={styles.linkButton}
              disabled={submitting}
            >
              <AppText variant="bodySmall" color={theme.textSecondary}>
                Уже есть аккаунт?{' '}
                <AppText variant="bodySmall" color={theme.primary}>
                  Войти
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
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
  },
  logoWrap: {
    alignItems: 'center',
    marginBottom: 4,
  },
  heading: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
  },
  form: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    gap: 14,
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
