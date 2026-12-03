import { Stack, router } from 'expo-router';
import { Search, X } from 'lucide-react-native';
import { BlurView } from 'expo-blur';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  type NativeScrollEvent,
  type NativeSyntheticEvent,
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

const AVATAR_SIZE = 124;
const COMPACT_HEADER_FADE_DISTANCE = 32;

export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const { logout, user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scrollOriginY, setScrollOriginY] = useState(0);
  const [profileHeaderY, setProfileHeaderY] = useState(0);
  const [profileNameY, setProfileNameY] = useState(0);
  const scrollOriginCaptured = useRef(false);
  const scrollY = useRef(new Animated.Value(0)).current;

  const displayName = user?.displayName?.trim() || 'Пользователь';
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

  const scrollDistance = Animated.subtract(scrollY, scrollOriginY);
  const profileNameScrollOffset = profileHeaderY + profileNameY;
  const compactTitleOpacity = scrollDistance.interpolate({
    inputRange: [
      profileNameScrollOffset,
      profileNameScrollOffset + COMPACT_HEADER_FADE_DISTANCE,
    ],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const profileScale = scrollDistance.interpolate({
    inputRange: [0, 180],
    outputRange: [1, 0.9],
    extrapolate: 'clamp',
  });
  const profileOpacity = scrollDistance.interpolate({
    inputRange: [0, 180],
    outputRange: [1, 0.72],
    extrapolate: 'clamp',
  });
  const profileBlurOpacity = scrollDistance.interpolate({
    inputRange: [0, 100, 180],
    outputRange: [0, 0.35, 0.8],
    extrapolate: 'clamp',
  });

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

  const onMainScroll = useMemo(
    () =>
      Animated.event(
        [{ nativeEvent: { contentOffset: { y: scrollY } } }],
        {
          useNativeDriver: true,
          listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
            if (scrollOriginCaptured.current) return;

            scrollOriginCaptured.current = true;
            setScrollOriginY(event.nativeEvent.contentOffset.y);
          },
        },
      ),
    [scrollY],
  );

  const headerTitle = () => (
    <Animated.Text
      numberOfLines={1}
      ellipsizeMode="tail"
      style={[
        styles.compactHeaderTitle,
        {
          color: theme.textPrimary,
          opacity: searchOpen ? 1 : compactTitleOpacity,
        },
      ]}
    >
      {displayName}
    </Animated.Text>
  );

  function toggleSearch() {
    scrollOriginCaptured.current = false;
    setScrollOriginY(0);
    scrollY.setValue(0);
    setSearchOpen((open) => !open);
    setQuery('');
  }

  const screenOptions = {
    title: displayName,
    headerLargeTitleEnabled: false,
    headerTitle:
      Platform.OS === 'ios'
        ? headerTitle
        : undefined,
    // Android keeps a React Native action. iOS uses the native toolbar
    // button below so the system can render its circular Liquid Glass shape.
    headerRight:
      Platform.OS === 'android'
        ? () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                searchOpen ? 'Закрыть поиск настроек' : 'Поиск настроек'
              }
              accessibilityState={{ expanded: searchOpen }}
              onPress={toggleSearch}
              hitSlop={10}
              style={styles.headerAction}
            >
              {searchOpen ? (
                <X color={theme.primary} size={22} />
              ) : (
                <Search color={theme.primary} size={22} />
              )}
            </Pressable>
          )
        : undefined,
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
      <Stack.Screen options={screenOptions} />
      {Platform.OS === 'ios' ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon={searchOpen ? 'xmark' : 'magnifyingglass'}
            accessibilityLabel={
              searchOpen ? 'Закрыть поиск настроек' : 'Поиск настроек'
            }
            separateBackground
            tintColor={theme.primary}
            onPress={toggleSearch}
          />
        </Stack.Toolbar>
      ) : null}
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
      onScroll={onMainScroll}
      scrollEventThrottle={16}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Stack.Screen options={screenOptions} />
      {Platform.OS === 'ios' ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon={searchOpen ? 'xmark' : 'magnifyingglass'}
            accessibilityLabel={
              searchOpen ? 'Закрыть поиск настроек' : 'Поиск настроек'
            }
            separateBackground
            tintColor={theme.primary}
            onPress={toggleSearch}
          />
        </Stack.Toolbar>
      ) : null}
      <View
        style={styles.profileHeader}
        onLayout={(event) => {
          setProfileHeaderY(event.nativeEvent.layout.y);
        }}
      >
        <Animated.View
          style={[
            styles.profileHeaderContent,
            {
              opacity: profileOpacity,
              transform: [{ scale: profileScale }],
            },
          ]}
        >
          <View
            style={[
              styles.avatar,
              { backgroundColor: theme.surfaceAccent },
            ]}
          >
            <Image
              source={require('../../../../assets/user-avatar.png')}
              style={styles.avatarImage}
              resizeMode="cover"
              accessibilityLabel="Аватар пользователя"
            />
          </View>

          {Platform.OS === 'ios' ? (
            <AppText
              variant="screenTitle"
              color={theme.textPrimary}
              style={styles.profileName}
              numberOfLines={1}
              onLayout={(event) => {
                setProfileNameY(event.nativeEvent.layout.y);
              }}
            >
              {displayName}
            </AppText>
          ) : null}

          {user?.username ? (
            <AppText
              variant="bodySmall"
              color={theme.textSecondary}
              style={styles.username}
            >
              @{user.username}
            </AppText>
          ) : null}
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[styles.profileBlur, { opacity: profileBlurOpacity }]}
        >
          <BlurView
            intensity={18}
            tint={colorScheme === 'dark' ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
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

  if (Platform.OS === 'ios') return content;

  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      {content}
    </SafeAreaView>
  );

}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  headerAction: {
    width: 44,
    height: 44,
    aspectRatio: 1,
    flexGrow: 0,
    flexShrink: 0,
    padding: 0,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactHeaderTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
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
  profileHeaderContent: {
    alignItems: 'center',
  },
  profileBlur: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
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
  profileName: {
    textAlign: 'center',
    marginBottom: 4,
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
