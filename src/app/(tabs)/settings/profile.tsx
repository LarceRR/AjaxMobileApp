import { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { AppText } from '../../../../components/Typography';
import { useAuth } from '../../../../features/auth/AuthProvider';
import { themes } from '../../../../theme/colors';

export default function ProfileScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const { user } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentInsetAdjustmentBehavior={
          Platform.OS === 'ios' ? 'automatic' : 'never'
        }
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.avatarBlock}>
          <View style={[styles.avatar, { backgroundColor: theme.surfaceAccent }]}>
            <Image
              source={require('../../../../assets/user-avatar.png')}
              style={styles.avatarImage}
            />
          </View>
          <AppText variant="bodySmall" color={theme.textMuted} style={styles.avatarHint}>
            Изменение фотографии недоступно
          </AppText>
        </View>

        <View style={[styles.form, { backgroundColor: theme.surface }]}>
          <View style={styles.field}>
            <AppText variant="label" color={theme.textMuted}>Имя профиля</AppText>
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              maxLength={120}
              placeholder="Введите имя"
              placeholderTextColor={theme.textMuted}
              selectionColor={theme.primary}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border }]}
            />
          </View>
          <View style={[styles.field, { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <AppText variant="label" color={theme.textMuted}>Email</AppText>
            <TextInput
              value={email}
              onChangeText={setEmail}
              maxLength={254}
              placeholder="Добавьте email"
              placeholderTextColor={theme.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              selectionColor={theme.primary}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border }]}
            />
          </View>
        </View>

        <View style={[styles.notice, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <AppText variant="bodySmall" color={theme.textSecondary}>
            Backend не предоставляет endpoint для обновления профиля и загрузки фотографии. Данные не отправляются и не сохраняются локально как подтверждённые изменения.
          </AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled
          style={[styles.saveButton, { backgroundColor: theme.surfaceAccent }]}
        >
          <AppText variant="button" color={theme.textMuted}>Сохранить</AppText>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  avatarBlock: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatar: {
    width: 124,
    height: 124,
    borderRadius: 62,
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarHint: {
    marginTop: 10,
  },
  form: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  field: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
  },
  input: {
    height: 46,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    marginTop: 8,
    fontSize: 16,
  },
  notice: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 14,
    marginTop: 16,
  },
  saveButton: {
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
});
