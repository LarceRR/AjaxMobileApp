import { Stack, router } from 'expo-router';
import { Search, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '../../../../components/Typography';
import { SettingsGroup } from '../../../../components/settings/SettingsGroup';
import {
  settingsGroups,
  type SettingsItem,
} from '../../../../components/settings/settingsConfig';
import { useAuth } from '../../../../features/auth/AuthProvider';
import { themes } from '../../../../theme/colors';

const AVATAR_SIZE = 104;

export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const { logout, user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [avatarHeight, setAvatarHeight] = useState(0);
  const scrollY = useRef(new Animated.Value(0)).current;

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

    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        setSearchOpen(false);
        setQuery('');
        return true;
      },
    );

    return () => subscription.remove();
  }, [searchOpen]);

  useEffect(() => {
    // The main and search views are separate scroll containers.
    // Reset the animation value when switching between them.
    scrollY.setValue(0);
  }, [searchOpen, scrollY]);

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

  const avatarMotionRange = Math.max(1, avatarHeight);
  const avatarScale = scrollY.interpolate({
    inputRange: [0, avatarMotionRange],
    outputRange: [1, 0.96],
    extrapolate: 'clamp',
  });
  const avatarOpacity = scrollY.interpolate({
    inputRange: [0, avatarMotionRange],
    outputRange: [1, 0.94],
    extrapolate: 'clamp',
  });

  const screenOptions = {
    title: user?.displayName || 'Настройки',
    headerLargeTitleEnabled: Platform.OS === 'ios',
    headerRight: () => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          searchOpen ? 'Закрыть поиск настроек' : 'Поиск настроек'
        }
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
  };

  const content = searchOpen ? (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.background }]}
      contentInsetAdjustmentBehavior={
        Platform.OS === 'ios' ? 'automatic' : 'never'
      }
      contentContainerStyle={styles.searchContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.searchField,
          { backgroundColor: theme.surfaceAccent },
        ]}
      >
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Очистить поиск"
            onPress={() => setQuery('')}
            hitSlop={8}
          >
            <X size={18} color={theme.iconMuted} />
          </Pressable>
        ) : null}
      </View>

      {searchResults.length ? (
        searchResults.map((item) => (
          <SettingsGroup
            key={item.id}
            group={{
              id: item.group,
              title: item.group === 'profile' ? 'Профиль' : '',
              items: [item],
            }}
            onPressItem={openItem}
          />
        ))
      ) : (
        <View style={styles.empty}>
          <AppText
            variant="cardTitle"
            color={theme.textPrimary}
            style={styles.emptyTitle}
          >
            Ничего не найдено
          </AppText>
          <AppText variant="bodySmall" color={theme.textMuted}>
            Попробуйте другое название или ключевое слово.
          </AppText>
        </View>
      )}
    </ScrollView>
  ) : (
    <Animated.ScrollView
      style={[styles.scroll, { backgroundColor: theme.background }]}
      contentInsetAdjustmentBehavior={
        Platform.OS === 'ios' ? 'automatic' : 'never'
      }
      onScroll={Animated.event(
        [{ nativeEvent: { contentOffset: { y: scrollY } } }],
        { useNativeDriver: true },
      )}
      scrollEventThrottle={16}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.profileHeader}>
        <Animated.View
          onLayout={(event) => {
            const nextHeight = event.nativeEvent.layout.height;
            setAvatarHeight((currentHeight) =>
              currentHeight === nextHeight ? currentHeight : nextHeight,
            );
          }}
          style={[
            styles.avatar,
            {
              backgroundColor: theme.surfaceAccent,
              opacity: Platform.OS === 'ios' ? avatarOpacity : 1,
              transform: [
                {
                  scale: Platform.OS === 'ios' ? avatarScale : 1,
                },
              ],
            },
          ]}
        >
          <Image
            source={require('../../../../assets/user-avatar.png')}
            style={styles.avatarImage}
            resizeMode="cover"
            accessibilityLabel="Аватар пользователя"
          />
        </Animated.View>

        {user?.username ? (
          <AppText
            variant="bodySmall"
            color={theme.textSecondary}
            style={styles.username}
          >
            @{user.username}
          </AppText>
        ) : null}
      </View>

      {settingsGroups.map((group) => (
        <SettingsGroup
          key={group.id}
          group={group}
          onPressItem={openItem}
        />
      ))}

      <Pressable
        accessibilityRole="button"
        disabled={submitting}
        onPress={handleLogout}
        style={[
          styles.logoutButton,
          {
            backgroundColor: theme.surface,
            borderColor: theme.error,
          },
        ]}
      >
        {submitting ? (
          <ActivityIndicator color={theme.error} />
        ) : (
          <AppText variant="button" color={theme.error}>
            Выйти из аккаунта
          </AppText>
        )}
      </Pressable>
    </Animated.ScrollView>
  );

  const screen = (
    <>
      <Stack.Screen options={screenOptions} />
      {Platform.OS === 'ios' ? (
        content
      ) : (
        <SafeAreaView
          edges={['left', 'right', 'bottom']}
          style={[styles.container, { backgroundColor: theme.background }]}
        >
          {content}
        </SafeAreaView>
      )}
    </>
  );

  return screen;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  headerAction: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  searchContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
  },
  searchField: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontSize: 16,
  },
  profileHeader: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 24,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    marginBottom: 12,
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  username: {
    textAlign: 'center',
  },
  empty: {
    alignItems: 'center',
    paddingTop: 80,
  },
  emptyTitle: {
    marginBottom: 6,
  },
  logoutButton: {
    minHeight: 52,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
});
