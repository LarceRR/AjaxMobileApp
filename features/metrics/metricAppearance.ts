import {
  Activity,
  BatteryCharging,
  BedDouble,
  Bell,
  Car,
  ChartLine,
  CreditCard,
  CookingPot,
  Droplets,
  Flame,
  Gauge,
  Home,
  Lightbulb,
  Lock,
  Moon,
  Plug,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Thermometer,
  Tv,
  Utensils,
  Wallet,
  Waves,
  Wifi,
  Wind,
  Zap,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import type { ThemeColors } from '../../theme/colors';

export type MetricIconOption = {
  value: string;
  label: string;
  Icon: LucideIcon;
};

export const METRIC_ICON_OPTIONS: MetricIconOption[] = [
  { value: 'droplets', label: 'Вода', Icon: Droplets },
  { value: 'zap', label: 'Электричество', Icon: Zap },
  { value: 'flame', label: 'Газ / тепло', Icon: Flame },
  { value: 'wallet', label: 'Деньги', Icon: Wallet },
  { value: 'activity', label: 'Активность', Icon: Activity },
  { value: 'gauge', label: 'Счётчик', Icon: Gauge },
  { value: 'home', label: 'Дом', Icon: Home },
  { value: 'thermometer', label: 'Температура', Icon: Thermometer },
  { value: 'lightbulb', label: 'Свет', Icon: Lightbulb },
  { value: 'plug', label: 'Розетка', Icon: Plug },
  { value: 'battery-charging', label: 'Батарея', Icon: BatteryCharging },
  { value: 'wind', label: 'Воздух', Icon: Wind },
  { value: 'sun', label: 'Солнце', Icon: Sun },
  { value: 'moon', label: 'Ночь', Icon: Moon },
  { value: 'car', label: 'Автомобиль', Icon: Car },
  { value: 'credit-card', label: 'Банковская карта', Icon: CreditCard },
  { value: 'chart-line', label: 'График', Icon: ChartLine },
  { value: 'shield-check', label: 'Безопасность', Icon: ShieldCheck },
  { value: 'wifi', label: 'Интернет', Icon: Wifi },
  { value: 'bell', label: 'События', Icon: Bell },
  { value: 'waves', label: 'Вода / волны', Icon: Waves },
  { value: 'shopping-cart', label: 'Покупки', Icon: ShoppingCart },
  { value: 'utensils', label: 'Питание', Icon: Utensils },
  { value: 'cooking-pot', label: 'Кухня', Icon: CookingPot },
  { value: 'bed-double', label: 'Спальня', Icon: BedDouble },
  { value: 'tv', label: 'Техника', Icon: Tv },
  { value: 'lock', label: 'Замок', Icon: Lock },
];

const ICONS: Record<string, LucideIcon> = Object.fromEntries(
  METRIC_ICON_OPTIONS.map((item) => [item.value, item.Icon]),
);

export function getMetricIcon(icon: string): LucideIcon {
  return ICONS[icon] ?? Gauge;
}

export function getMetricTint(color: string, theme: ThemeColors): string {
  if (color === 'info') return theme.info;
  if (color === 'success') return theme.success;
  if (color === 'warn') return theme.warn;
  if (color === 'primary') return theme.primary;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toUpperCase();
  return theme.primary;
}
