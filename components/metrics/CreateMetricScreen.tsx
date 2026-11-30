import { useState, type ReactNode } from 'react';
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
import { useSQLiteContext } from 'expo-sqlite';
import { Stack, useRouter } from 'expo-router';
import { Activity, Check, ChevronDown, Plus, X } from 'lucide-react-native';
import { themes, type ThemeColors } from '../../theme/colors';
import { AppText } from '../Typography';
import { createMetric } from '../../features/metrics/metricsRepository';
import { getMetricIcon, getMetricTint, METRIC_ICON_OPTIONS } from '../../features/metrics/metricAppearance';
import type { MetricMode } from '../../features/metrics/types';

const UNIT_PRESETS: Record<MetricMode, string[]> = {
  counter: ['м³', 'кВт·ч', 'л', 'Гкал', 'шт', 'кг'],
  event: ['₽', '$', '€', 'шт', 'раз', 'час'],
  measurement: ['°C', '%', 'кВт', 'В', 'А', 'л', 'кг', 'см', 'м', 'дБ'],
};

const CUSTOM_COLORS = [
  '#FF453A',
  '#FF9F0A',
  '#FFD60A',
  '#32D74B',
  '#64D2FF',
  '#0A84FF',
  '#5E5CE6',
  '#BF5AF2',
  '#FF375F',
  '#A2845E',
  '#8E8E93',
  '#FFFFFF',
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

function normalizeHexColor(value: string) {
  const normalized = value.trim().replace(/^#/, '');
  return /^[0-9a-f]{6}$/i.test(normalized) ? '#' + normalized.toUpperCase() : null;
}

export function CreateMetricScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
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
  const [hexColorInput, setHexColorInput] = useState('');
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
    setHexColorInput('');
  };

  const colorOptions = [
    { value: 'info', color: theme.info, label: 'Информация' },
    { value: 'success', color: theme.success, label: 'Успех' },
    { value: 'warn', color: theme.warn, label: 'Акцент' },
    { value: 'primary', color: theme.primary, label: 'Основной' },
  ];

  const submit = async () => {
    if (hexColorInput.trim() && !normalizeHexColor(hexColorInput)) {
      setError('Проверь HEX-код цвета: нужно шесть символов, например #FF9F0A.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = await createMetric(db, {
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
      router.replace('/metrics/' + id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать показатель.');
    } finally {
      setSaving(false);
    }
  };

  const selectedIconOption = METRIC_ICON_OPTIONS.find((item) => item.value === selectedIcon);
  const SelectedIcon = selectedIconOption?.Icon ?? Activity;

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
      <KeyboardAvoidingView
        style={[styles.screen, { backgroundColor: theme.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scroll}
          contentInsetAdjustmentBehavior={Platform.OS === 'ios' ? 'automatic' : 'never'}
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
              {METRIC_ICON_OPTIONS.map((item) => {
                const Icon = item.Icon;
                const selected = selectedIcon === item.value;
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => setSelectedIcon(item.value)}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected }}
                    style={[
                      styles.iconChoice,
                      {
                        backgroundColor: selected ? theme.surfaceAccent : theme.surface,
                        borderColor: selected ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Icon color={selected ? theme.primary : theme.iconMuted} size={20} />
                  </Pressable>
                );
              })}
            </View>
          </FormField>

          <FormField label="Цвет" theme={theme}>
            <View style={styles.colorGrid}>
              {colorOptions.map((option) => (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setSelectedColor(option.value);
                    setHexColorInput('');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  accessibilityState={{ selected: selectedColor === option.value }}
                  style={[
                    styles.colorChoice,
                    {
                      borderColor: selectedColor === option.value ? theme.textPrimary : theme.border,
                      backgroundColor: theme.surface,
                    },
                  ]}
                >
                  <View style={[styles.colorSwatch, { backgroundColor: option.color }]} />
                </Pressable>
              ))}
              {CUSTOM_COLORS.map((color) => (
                <Pressable
                  key={color}
                  onPress={() => {
                    setSelectedColor(color);
                    setHexColorInput(color);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={'Цвет ' + color}
                  accessibilityState={{ selected: selectedColor === color }}
                  style={[
                    styles.colorChoice,
                    {
                      borderColor: selectedColor === color ? theme.textPrimary : theme.border,
                      backgroundColor: theme.surface,
                    },
                  ]}
                >
                  <View style={[styles.colorSwatch, { backgroundColor: color }]} />
                </Pressable>
              ))}
            </View>
            <View style={styles.hexInputRow}>
              <TextInput
                value={hexColorInput}
                onChangeText={(value) => {
                  setHexColorInput(value);
                  const normalized = normalizeHexColor(value);
                  if (normalized) setSelectedColor(normalized);
                }}
                placeholder="#FF9F0A"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={7}
                style={[
                  styles.input,
                  styles.hexInput,
                  { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              />
              <View style={[styles.hexPreview, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                <View
                  style={[
                    styles.hexPreviewSwatch,
                    { backgroundColor: normalizeHexColor(hexColorInput) ?? (selectedColor.startsWith('#') ? selectedColor : theme.primary) },
                  ]}
                />
              </View>
            </View>
            {hexColorInput.length > 0 && !normalizeHexColor(hexColorInput) ? (
              <AppText variant="micro" color={theme.textMuted}>Введи HEX-код из шести символов, например #FF9F0A.</AppText>
            ) : null}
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
      </KeyboardAvoidingView>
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
  scroll: { flex: 1 },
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
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconChoice: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colorChoice: {
    width: 42,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.12)' },
  hexInputRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  hexInput: { flex: 1 },
  hexPreview: {
    width: 48,
    height: 46,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hexPreviewSwatch: { width: 25, height: 25, borderRadius: 8 },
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
