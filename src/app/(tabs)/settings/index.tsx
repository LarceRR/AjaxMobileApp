import { Stack, router } from 'expo-router';
import { Search, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../../../components/Typography';
import { SettingsGroup } from '../../../../components/settings/SettingsGroup';
import { settingsGroups, type SettingsItem } from '../../../../components/settings/settingsConfig';
import { useAuth } from '../../../../features/auth/AuthProvider';
import { themes } from '../../../../theme/colors';

export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const { logout, user } = useAuth();
  const insets = useSafeAreaInsets();
  const [submitting, setSubmitting] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scrollY] = useState(() => new Animated.Value(0));

  const normalizedQuery = query.trim().toLocaleLowerCase('ru');
  const allItems = settingsGroups.flatMap((group) => group.items);
  const searchResults = normalizedQuery
    ? allItems.filter((item) =>
        [item.title, item.description, ...item.keywords]
          .join(' ')
          .toLocaleLowerCase('ru')
          .includes(normalizedQuery),
      )
    : allItems;

  useEffect(() => {
    if (!searchOpen || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSearchOpen(false);
      setQuery('');
      return true;
    });
    return () => subscription.remove();
  }, [searchOpen]);

  async function handleLogout() {
    if (submitting) return;
    setSubmitting(true);
    await logout();
  }

  function openItem(item: SettingsItem) {
    if (item.route === '/(tabs)/settings/profile') {
      router.push('/(tabs)/settings/profile');
      return;
    }
    router.push({
      pathname: '/(tabs)/settings/placeholder',
      params: item.params,
    });
  }

  const avatarScale = scrollY.interpolate({
    inputRange: [0, 170],
    outputRange: [1, 0.48],
    extrapolate: 'clamp',
  });

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: user?.displayName || 'Настройки',
          headerTitleAlign: 'center',
          headerLargeTitleEnabled: Platform.OS === 'ios',
          headerLargeTitleStyle: {
            color: theme.textPrimary,
            fontWeight: '700',
          },
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={searchOpen ? 'Закрыть поиск настроек' : 'Поиск настроек'}
              onPress={() => {
                setSearchOpen((open) => !open);
                setQuery('');
              }}
              hitSlop={10}
              style={styles.headerAction}
            >
              {searchOpen ? (
                <X color={theme.primary} size={22} />
              ) : (
                <Search color={theme.primary} size={22} />
              )}
            </Pressable>
          ),
        }}
      />

      {searchOpen ? (
        <View style={styles.searchContainer}>
          <View style={[styles.searchField, { backgroundColor: theme.surfaceAccent }]}>
            <Search size={18} color={theme.iconMuted} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder="Поиск настроек"
              placeholderTextColor={theme.textMuted}
              selectionColor={theme.primary}
              style={[styles.searchInput, { color: theme.textPrimary }]}
              returnKeyType="search"
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Очистить поиск" onPress={() => setQuery('')}>
                <X size={18} color={theme.iconMuted} />
              </Pressable>
            ) : null}
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.searchResults, { paddingBottom: insets.bottom + 32 }]}
          >
            {searchResults.length ? searchResults.map((item) => (
              <SettingsGroup
                key={item.id}
                group={{ id: item.group, title: item.group === 'profile' ? 'Профиль' : '', items: [item] }}
                onPressItem={openItem}
              />
            )) : (
              <View style={styles.empty}>
                <AppText variant="cardTitle" color={theme.textPrimary} style={styles.emptyTitle}>Ничего не найдено</AppText>
                <AppText variant="bodySmall" color={theme.textMuted}>Попробуйте другое название или ключевое слово.</AppText>
              </View>
            )}
          </ScrollView>
        </View>
      ) : (
        <Animated.ScrollView
          contentInsetAdjustmentBehavior={Platform.OS === 'ios' ? 'automatic' : 'never'}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollY } } }],
            { useNativeDriver: true },
          )}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 120 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.profileHeader}>
            <Animated.View
              style={[
                styles.avatar,
                {
                  backgroundColor: theme.surfaceAccent,
                  transform: [{ scale: Platform.OS === 'ios' ? avatarScale : 1 }],
                },
              ]}
            >
              <Image
                source={require('../../../../assets/user-avatar.png')}
                style={styles.avatarImage}
                resizeMode="cover"
              />
            </Animated.View>
            <AppText variant="display" color={theme.textPrimary} style={styles.name} numberOfLines={1}>
              {user?.displayName || 'Пользователь'}
            </AppText>
            {user?.username ? (
              <AppText variant="bodySmall" color={theme.textSecondary} style={styles.username}>
                @{user.username}
              </AppText>
            ) : null}
          </View>

          {settingsGroups.map((group) => (
            <SettingsGroup key={group.id} group={group} onPressItem={openItem} />
          ))}

          <Pressable
            accessibilityRole="button"
            disabled={submitting}
            onPress={handleLogout}
            style={[styles.logoutButton, { backgroundColor: theme.surface, borderColor: theme.error }]}
          >
            {submitting ? (
              <ActivityIndicator color={theme.error} />
            ) : (
              <AppText variant="button" color={theme.error}>Выйти из аккаунта</AppText>
            )}
          </Pressable>
        </Animated.ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerAction: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  searchField: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  scrollContent: {
    paddingHorizontal: 16,
  },
  searchResults: {
    flexGrow: 1,
    paddingTop: 8,
  },
  profileHeader: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
  },
  avatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    marginBottom: 12,
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  name: {
    textAlign: 'center',
  },
  username: {
    textAlign: 'center',
    marginTop: 4,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 80,
  },
  emptyTitle: {
    marginBottom: 6,
  },
  logoutButton: {
    height: 52,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
});
