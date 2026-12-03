import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { Stack, useRouter } from 'expo-router';
import { Check, ChevronDown, Palette, Plus, Search, X } from 'lucide-react-native';
import { themes, type ThemeColors } from '../../theme/colors';
import { AppText } from '../Typography';
import { createMetric } from '../../features/metrics/metricsRepository';
import { useAuth } from '../../features/auth/AuthProvider';
import { useMetricsSync } from '../../features/metrics/MetricsSyncProvider';
import { getMetricIcon, getMetricTint, METRIC_ICON_OPTIONS } from '../../features/metrics/metricAppearance';
import type { MetricMode } from '../../features/metrics/types';

const UNIT_PRESETS: Record<MetricMode, string[]> = {
  counter: ['м³', 'кВт·ч', 'л', 'Гкал', 'шт', 'кг'],
  event: ['₽', '$', '€', 'шт', 'раз', 'час'],
  measurement: ['°C', '%', 'кВт', 'В', 'А', 'л', 'кг', 'см', 'м', 'дБ'],
};

const PICKER_COLORS = [
  '#18181B', '#3F3F46', '#71717A', '#A1A1AA', '#D4D4D8',
  '#7F1D1D', '#B91C1C', '#DC2626', '#F87171', '#FECACA',
  '#7C2D12', '#C2410C', '#EA580C', '#FB923C', '#FED7AA',
  '#713F12', '#A16207', '#CA8A04', '#FACC15', '#FEF08A',
  '#14532D', '#166534', '#16A34A', '#4ADE80', '#BBF7D0',
  '#1E3A8A', '#1D4ED8', '#2563EB', '#60A5FA', '#BFDBFE',
  '#581C87', '#7E22CE', '#9333EA', '#C084FC', '#E9D5FF',
];

function defaultUnit(mode: MetricMode) {
  if (mode === 'counter') return 'м³';
  if (mode === 'event') return '₽';
  return '°C';
}

function defaultIcon(mode: MetricMode) {
  if (mode === 'counter') return 'droplets';
  if (mode === 'event') return 'wallet';
  return 'activity';
}

function defaultColor(mode: MetricMode) {
  if (mode === 'counter') return 'info';
  if (mode === 'event') return 'success';
  return 'warn';
}

function normalizeHexColor(value: string): string | null {
  const hex = value.trim().replace(/^#/, '');
  return /^[\da-f]{6}$/i.test(hex) ? `#${hex.toUpperCase()}` : null;
}

export function CreateMetricScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { user } = useAuth();
  const { syncNow } = useMetricsSync();
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? themes.dark : themes.light;
  const [mode, setMode] = useState<MetricMode>('counter');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('м³');
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const [category, setCategory] = useState('Коммунальные услуги');
  const [initialValue, setInitialValue] = useState('');
  const [location, setLocation] = useState('');
  const [serial, setSerial] = useState('');
  const [precision, setPrecision] = useState(3);
  const [selectedIcon, setSelectedIcon] = useState('droplets');
  const [selectedColor, setSelectedColor] = useState('info');
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [customColorPickerOpen, setCustomColorPickerOpen] = useState(false);
  const [hexColorInput, setHexColorInput] = useState('');
  const [hexColorError, setHexColorError] = useState<string | null>(null);
  const [iconSearch, setIconSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectMode = (next: MetricMode) => {
    setMode(next);
    setUnit(defaultUnit(next));
    setUnitPickerOpen(false);
    setCategory(next === 'event' ? 'Финансы' : next === 'counter' ? 'Коммунальные услуги' : 'Дом');
    setPrecision(next === 'counter' ? 3 : next === 'event' ? 2 : 1);
    setSelectedIcon(defaultIcon(next));
    setSelectedColor(defaultColor(next));
    setIconPickerOpen(false);
  };

  const colorOptions = [
    theme.info,
    theme.success,
    theme.warn,
    theme.primary,
    '#FF453A',
    '#FFD60A',
    '#64D2FF',
    '#5E5CE6',
    '#FF375F',
  ];
  const resolvedSelectedColor = getMetricTint(selectedColor, theme).toUpperCase();
  const hasCustomColor = /^#[0-9A-F]{6}$/.test(resolvedSelectedColor)
    && !colorOptions.some((color) => color.toUpperCase() === resolvedSelectedColor);

  const openColorPicker = () => {
    setHexColorInput(resolvedSelectedColor);
    setHexColorError(null);
    setCustomColorPickerOpen(true);
  };

  const applyHexColor = () => {
    const color = normalizeHexColor(hexColorInput);
    if (!color) {
      setHexColorError('Введите HEX-цвет в формате #RRGGBB.');
      return;
    }

    setSelectedColor(color);
    setCustomColorPickerOpen(false);
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      if (!user) throw new Error('Войдите в аккаунт, чтобы создать показатель.');
      const id = await createMetric(db, user.id, {
        name,
        mode,
        categoryId: category.trim() || 'Другое',
        unit: unit.trim(),
        precision,
        icon: selectedIcon,
        color: selectedColor,
        initialValue,
        locationLabel: location,
        meterSerialNumber: serial,
      });
      void syncNow();
      router.replace(`/metrics/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать показатель.');
    } finally {
      setSaving(false);
    }
  };

  const SelectedIcon = getMetricIcon(selectedIcon);
  const quickIconOptions = ['droplets', 'zap', 'flame', 'wallet'].map((value) => METRIC_ICON_OPTIONS.find((item) => item.value === value)).filter((item): item is (typeof METRIC_ICON_OPTIONS)[number] => Boolean(item));
  const visibleIcons = METRIC_ICON_OPTIONS.filter((item) => item.value.includes(iconSearch.trim().toLowerCase()) || item.label.toLowerCase().includes(iconSearch.trim().toLowerCase()));
  return (
    <>
      <Stack.Screen
        options={{
          title: 'Новый показатель',
          headerRight: Platform.OS === 'ios'
            ? () => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Закрыть создание показателя"
                  onPress={() => router.back()}
                  hitSlop={10}
                  style={styles.headerAction}
                >
                  <X size={20} color={theme.textSecondary} />
                </Pressable>
              )
            : undefined,
        }}
      />
      <ScrollView
        style={[styles.screen, { backgroundColor: theme.background }]}
        contentInsetAdjustmentBehavior={Platform.OS === 'ios' ? 'automatic' : 'never'}
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {Platform.OS !== 'ios' ? (
            <View style={styles.androidTitle}>
              <AppText variant="sectionTitle" color={theme.textPrimary}>Новый показатель</AppText>
              <AppText variant="caption" color={theme.textMuted}>Настрой его под свои задачи</AppText>
            </View>
          ) : null}

          <FormField label="Тип показателя" theme={theme}>
            <View style={styles.modeGrid}>
              {([
                { value: 'counter', label: 'Счётчик', icon: 'gauge' },
                { value: 'event', label: 'Журнал', icon: 'wallet' },
                { value: 'measurement', label: 'Измерение', icon: 'activity' },
              ] as const).map((item) => {
                const Icon = getMetricIcon(item.icon);
                const selected = mode === item.value;
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => selectMode(item.value)}
                    style={[
                      styles.modeOption,
                      {
                        backgroundColor: selected ? theme.surfaceAccent : theme.surface,
                        borderColor: selected ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Icon color={selected ? theme.primary : theme.iconMuted} size={20} />
                    <AppText variant="caption" color={selected ? theme.textPrimary : theme.textSecondary}>
                      {item.label}
                    </AppText>
                    {selected ? <Check color={theme.primary} size={14} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </FormField>

          <FormField label="Иконка" theme={theme}>
            <View style={styles.iconGrid}>
              {quickIconOptions.map((item) => {
                const Icon = item.Icon;
                const selected = selectedIcon === item.value;
                return <Pressable key={item.value} onPress={() => setSelectedIcon(item.value)} accessibilityRole="button" accessibilityLabel={item.label} style={[styles.iconChoice, { backgroundColor: selected ? theme.surfaceAccent : theme.surface, borderColor: selected ? theme.primary : theme.border }]}><Icon color={selected ? theme.primary : theme.iconMuted} size={22} /></Pressable>;
              })}
              <Pressable onPress={() => { setIconSearch(''); setIconPickerOpen(true); }} accessibilityRole="button" accessibilityLabel="Найти иконку во всём Lucide" style={[styles.iconChoice, styles.pickerAction, { backgroundColor: theme.surface, borderColor: theme.border }]}><Search color={theme.textSecondary} size={21} /></Pressable>
            </View>
          </FormField>
          <FormField label="Цвет" theme={theme}>
            <View style={styles.colorGrid}>
              <View style={styles.colorGridRow}>
                {colorOptions.slice(0, 5).map((color) => {
                  const selected = resolvedSelectedColor === color.toUpperCase();
                  return (
                    <Pressable
                      key={color}
                      onPress={() => {
                        setSelectedColor(color);
                        setCustomColorPickerOpen(false);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Выбрать цвет ${color}`}
                      accessibilityState={{ selected }}
                      style={[
                        styles.colorChoice,
                        {
                          backgroundColor: theme.surface,
                          borderColor: selected ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <View style={[styles.colorSwatch, { backgroundColor: color }]} />
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.colorGridRow}>
                {colorOptions.slice(5).map((color) => {
                  const selected = resolvedSelectedColor === color.toUpperCase();
                  return (
                    <Pressable
                      key={color}
                      onPress={() => {
                        setSelectedColor(color);
                        setCustomColorPickerOpen(false);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Выбрать цвет ${color}`}
                      accessibilityState={{ selected }}
                      style={[
                        styles.colorChoice,
                        {
                          backgroundColor: theme.surface,
                          borderColor: selected ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <View style={[styles.colorSwatch, { backgroundColor: color }]} />
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={openColorPicker}
                  accessibilityRole="button"
                  accessibilityLabel="Выбрать свой цвет"
                  accessibilityState={{
                    expanded: customColorPickerOpen,
                    selected: hasCustomColor,
                  }}
                  style={[
                    styles.colorChoice,
                    {
                      backgroundColor: theme.surface,
                      borderColor: customColorPickerOpen || hasCustomColor
                        ? theme.primary
                        : theme.border,
                    },
                  ]}
                >
                  <Palette
                    color={hasCustomColor ? resolvedSelectedColor : theme.textSecondary}
                    size={21}
                  />
                </Pressable>
              </View>
            </View>
          </FormField>

          <FormField label="Название" theme={theme}>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Например, Холодная вода"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
              returnKeyType="next"
            />
          </FormField>

          <FormField label="Единица измерения" theme={theme}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: unitPickerOpen }}
              onPress={() => setUnitPickerOpen((current) => !current)}
              style={[styles.unitDropdown, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <AppText variant="bodySmall" color={theme.textPrimary}>{unit || 'Выбрать единицу'}</AppText>
              <ChevronDown color={theme.iconMuted} size={18} />
            </Pressable>
            {unitPickerOpen ? (
              <View style={[styles.unitMenu, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.unitOptions}>
                  {UNIT_PRESETS[mode].map((option) => {
                    const selected = unit === option;
                    return (
                      <Pressable
                        key={option}
                        onPress={() => {
                          setUnit(option);
                          setUnitPickerOpen(false);
                        }}
                        style={[
                          styles.unitOption,
                          {
                            backgroundColor: selected ? theme.surfaceAccent : theme.background,
                            borderColor: selected ? theme.primary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="label" color={selected ? theme.textPrimary : theme.textSecondary}>{option}</AppText>
                      </Pressable>
                    );
                  })}
                </View>
                <TextInput
                  value={UNIT_PRESETS[mode].includes(unit) ? '' : unit}
                  onChangeText={setUnit}
                  placeholder="Или введи свою единицу"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.background, borderColor: theme.border }]}
                />
              </View>
            ) : null}
          </FormField>

          <View style={styles.twoFields}>
            <View style={styles.flexField}>
              <FormField label="Точность" theme={theme}>
                <View style={[styles.precisionRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  {[0, 1, 2, 3].map((value) => (
                    <Pressable
                      key={value}
                      onPress={() => setPrecision(value)}
                      style={[styles.precisionOption, precision === value && { backgroundColor: theme.surfaceAccent }]}
                    >
                      <AppText variant="label" color={precision === value ? theme.textPrimary : theme.textMuted}>
                        {value}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              </FormField>
            </View>
            <View style={styles.flexField}>
              <FormField label="Предпросмотр" theme={theme}>
                <View style={[styles.previewIconBox, { backgroundColor: theme.surfaceAccent }]}>
                  <SelectedIcon color={getMetricTint(selectedColor, theme)} size={22} />
                </View>
              </FormField>
            </View>
          </View>

          <FormField label="Категория" theme={theme}>
            <TextInput
              value={category}
              onChangeText={setCategory}
              placeholder="Например, Дом"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
          </FormField>

          <FormField
            label={mode === 'counter' ? 'Начальное показание (необязательно)' : mode === 'event' ? 'Первая сумма (необязательно)' : 'Первое измерение (необязательно)'}
            theme={theme}
          >
            <TextInput
              value={initialValue}
              onChangeText={setInitialValue}
              placeholder={precision === 0 ? '0' : precision === 2 ? '0,00' : '0,000'}
              keyboardType="decimal-pad"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
            />
          </FormField>

          {mode === 'counter' ? (
            <>
              <FormField label="Адрес или объект (необязательно)" theme={theme}>
                <TextInput
                  value={location}
                  onChangeText={setLocation}
                  placeholder="Квартира, дом, дача…"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
              </FormField>
              <FormField label="Номер счётчика (необязательно)" theme={theme}>
                <TextInput
                  value={serial}
                  onChangeText={setSerial}
                  placeholder="Серийный номер"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
              </FormField>
            </>
          ) : null}

          {error ? <AppText variant="caption" color={theme.error}>{error}</AppText> : null}
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => void submit()}
            style={[styles.submitButton, { backgroundColor: theme.primary, opacity: saving ? 0.6 : 1 }]}
          >
            {saving ? <ActivityIndicator color={theme.textOnAccent} /> : <Plus color={theme.textOnAccent} size={18} />}
            <AppText variant="button" color={theme.textOnAccent}>Создать показатель</AppText>
          </Pressable>
      </ScrollView>
      <Modal visible={iconPickerOpen} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'overFullScreen'} onRequestClose={() => setIconPickerOpen(false)}>
        <View style={[styles.pickerScreen, { backgroundColor: theme.background }]}>
          <View style={styles.pickerHeader}><AppText variant="sectionTitle" color={theme.textPrimary}>Все иконки Lucide</AppText><Pressable onPress={() => setIconPickerOpen(false)} hitSlop={10}><X color={theme.textSecondary} size={20} /></Pressable></View>
          <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}><Search color={theme.iconMuted} size={18} /><TextInput value={iconSearch} onChangeText={setIconSearch} placeholder="Поиск по названию" placeholderTextColor={theme.textMuted} autoCorrect={false} autoCapitalize="none" style={[styles.searchInput, { color: theme.textPrimary }]} /></View>
          <FlatList data={visibleIcons} keyExtractor={(item) => item.value} numColumns={5} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.pickerGrid} columnWrapperStyle={styles.pickerGridRow} ListEmptyComponent={<AppText variant="caption" color={theme.textMuted}>Ничего не найдено</AppText>} renderItem={({ item }) => { const Icon = item.Icon; const selected = selectedIcon === item.value; return <Pressable onPress={() => { setSelectedIcon(item.value); setIconPickerOpen(false); }} style={[styles.iconChoice, styles.modalIconChoice, { backgroundColor: selected ? theme.surfaceAccent : theme.surface, borderColor: selected ? theme.primary : theme.border }]}><Icon color={selected ? theme.primary : theme.iconMuted} size={22} /></Pressable>; }} />
        </View>
      </Modal>
      <Modal
        visible={customColorPickerOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'overFullScreen'}
        onRequestClose={() => setCustomColorPickerOpen(false)}
      >
        <View style={[styles.pickerScreen, { backgroundColor: theme.background }]}>
          <View style={styles.pickerHeader}>
            <AppText variant="sectionTitle" color={theme.textPrimary}>Выбор цвета</AppText>
            <Pressable
              onPress={() => setCustomColorPickerOpen(false)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Закрыть выбор цвета"
            >
              <X color={theme.textSecondary} size={20} />
            </Pressable>
          </View>
          <FlatList
            data={PICKER_COLORS}
            keyExtractor={(color) => color}
            numColumns={5}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.paletteList}
            columnWrapperStyle={styles.pickerGridRow}
            renderItem={({ item: color }) => {
              const selected = resolvedSelectedColor === color;
              return (
                <Pressable
                  onPress={() => {
                    setSelectedColor(color);
                    setCustomColorPickerOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Выбрать цвет ${color}`}
                  accessibilityState={{ selected }}
                  style={[
                    styles.colorChoice,
                    {
                      backgroundColor: theme.surface,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: color, borderColor: theme.border },
                    ]}
                  />
                </Pressable>
              );
            }}
          />
          <View style={styles.hexField}>
            <AppText variant="label" color={theme.textSecondary}>HEX</AppText>
            <View style={styles.hexInputRow}>
              <TextInput
                value={hexColorInput}
                onChangeText={(value) => {
                  setHexColorInput(value);
                  setHexColorError(null);
                }}
                placeholder="#RRGGBB"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={7}
                returnKeyType="done"
                onSubmitEditing={applyHexColor}
                style={[
                  styles.input,
                  styles.hexInput,
                  {
                    color: theme.textPrimary,
                    backgroundColor: theme.surface,
                    borderColor: hexColorError ? theme.error : theme.border,
                  },
                ]}
              />
              <Pressable
                onPress={applyHexColor}
                accessibilityRole="button"
                accessibilityLabel="Применить HEX-цвет"
                style={[styles.hexApply, { backgroundColor: theme.primary }]}
              >
                <AppText variant="label" color={theme.textOnAccent}>Применить</AppText>
              </Pressable>
            </View>
            {hexColorError ? (
              <AppText variant="caption" color={theme.error}>{hexColorError}</AppText>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

function FormField({
  label,
  theme,
  children,
}: {
  label: string;
  theme: ThemeColors;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <AppText variant="label" color={theme.textSecondary}>{label}</AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flexGrow: 1,
    gap: 15,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 28,
  },
  androidTitle: { gap: 3, marginBottom: 3 },
  headerAction: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  field: { gap: 7 },
  modeGrid: { flexDirection: 'row', gap: 8 },
  modeOption: {
    flex: 1,
    minHeight: 76,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  iconGrid: { flexDirection: 'row', gap: 8 },
  iconChoice: { flexBasis: 0, flexGrow: 1, aspectRatio: 1, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', minWidth: 0 },
  pickerAction: { borderStyle: 'dashed' },
  colorGrid: { flexDirection: 'column', gap: 8 },
  colorGridRow: { flexDirection: 'row', gap: 8 },
  colorChoice: { flex: 1, minWidth: 0, aspectRatio: 1, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  colorSwatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(127, 127, 127, 0.32)' },
  pickerScreen: { flex: 1, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20 },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  searchBox: { minHeight: 46, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 14 },
  searchInput: { flex: 1, minHeight: 44, fontSize: 16 },
  pickerGrid: { gap: 9, paddingBottom: 28 },
  pickerGridRow: { gap: 9 },
  paletteList: { flexGrow: 1, gap: 9, paddingBottom: 12 },
  hexField: { gap: 7, paddingTop: 12 },
  hexInputRow: { flexDirection: 'row', gap: 8 },
  hexInput: { flex: 1 },
  hexApply: { minHeight: 46, borderRadius: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  modalIconChoice: { flexBasis: 0, minWidth: 0 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, fontSize: 15 },
  unitDropdown: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  unitMenu: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 10 },
  unitOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  unitOption: { minHeight: 36, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  twoFields: { flexDirection: 'row', gap: 10 },
  flexField: { flex: 1, minWidth: 0 },
  precisionRow: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 3,
  },
  precisionOption: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  previewIconBox: { minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  submitButton: {
    minHeight: 50,
    borderRadius: 15,
    flexDirection: 'row',
    gap: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 3,
  },
});
