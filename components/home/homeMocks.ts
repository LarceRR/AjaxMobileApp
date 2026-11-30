import {
  Coffee,
  Lightbulb,
  Thermometer,
  Wind,
} from 'lucide-react-native';
import type {
  HomeDevice,
  HomeMetric,
  QuickScenario,
  RoomFilter,
} from './types';

export const HOME_METRICS: readonly HomeMetric[] = [
  { id: 'temperature', icon: 'temperature', value: '22,5°', label: 'Температура' },
  { id: 'humidity', icon: 'humidity', value: '45%', label: 'Влажность' },
  { id: 'energy', icon: 'energy', value: '3,8', label: 'Сегодня, кВт·ч' },
] as const;

export const METRIC_CHART_YEAR = 2026;
const DAYS_IN_2026 = 365;

const mulberry32 = (seed: number) => () => {
  let next = seed + 0x6d2b79f5;
  seed = next;
  let t = Math.imul(next ^ (next >>> 15), next | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const createDailySeries = (
  seed: number,
  sample: (season: number, noise: number, dayIndex: number) => number,
) => {
  const random = mulberry32(seed);

  return Array.from({ length: DAYS_IN_2026 }, (_, dayIndex) => {
    const season = Math.cos((dayIndex / DAYS_IN_2026 - 0.04) * Math.PI * 2);
    return sample(season, random(), dayIndex);
  });
};

export const METRIC_YEAR_DAILY = {
  temperature: createDailySeries(11, (season, noise) =>
    clamp(21.4 - season * 1.8 + (noise - 0.5) * 1.5, 17.8, 26.4),
  ),
  humidity: createDailySeries(23, (season, noise) =>
    clamp(47 + season * 9 + (noise - 0.5) * 8, 28, 68),
  ),
  energy: createDailySeries(41, (season, noise, dayIndex) => {
    const weekend = [0, 6].includes(dateWeekday(METRIC_CHART_YEAR, dayIndex))
      ? 0.35
      : 0;
    return clamp(3.1 + season * 1.35 + weekend + (noise - 0.5) * 0.7, 1.4, 6.2);
  }),
} as const;

export function buildMetricHourly(
  metricId: HomeMetric['id'],
  dayIndex: number,
  dailyValue: number,
): number[] {
  const random = mulberry32(300 + dayIndex * 19 + metricId.length * 13);

  return Array.from({ length: 24 }, (_, hour) => {
    const dayWave = Math.sin(((hour - 6) / 24) * Math.PI * 2);
    const evening = hour >= 18 && hour <= 22 ? 0.35 : 0;
    const noise = (random() - 0.5) * 0.22;

    if (metricId === 'temperature') {
      return clamp(dailyValue + dayWave * 0.9 + noise, 17.2, 27);
    }

    if (metricId === 'humidity') {
      return clamp(dailyValue - dayWave * 4 + noise * 6, 26, 72);
    }

    const morningPeak = hour >= 7 && hour <= 9 ? 0.28 : 0;
    return clamp(
      dailyValue / 24 + (dayWave * 0.04 + evening * 0.06 + morningPeak + noise * 0.03),
      0.04,
      0.55,
    );
  });
}

function dateWeekday(year: number, dayIndex: number) {
  return new Date(year, 0, 1 + dayIndex).getDay();
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export const QUICK_SCENARIOS: readonly QuickScenario[] = [
  { id: 'home', title: 'Я дома', icon: 'chair' },
  { id: 'away', title: 'Ушёл', icon: 'house' },
  { id: 'night', title: 'Ночь', icon: 'moon' },
] as const;

export const ROOM_FILTERS: readonly RoomFilter[] = [
  'Все',
  'Гостиная',
  'Спальня',
  'Кухня',
] as const;

export const INITIAL_HOME_DEVICES: readonly HomeDevice[] = [
  {
    id: 'main-light',
    name: 'Основной свет',
    room: 'Гостиная',
    icon: 'light',
    iconComponent: Lightbulb,
    enabled: true,
    detail: 'Вкл. · яркость 80%',
  },
  {
    id: 'climate',
    name: 'Климат',
    room: 'Гостиная',
    icon: 'climate',
    iconComponent: Thermometer,
    enabled: true,
    detail: '22° · авто',
  },
  {
    id: 'floor-lamp',
    name: 'Торшер',
    room: 'Спальня',
    icon: 'lamp',
    iconComponent: Lightbulb,
    enabled: false,
    detail: 'Выключен',
  },
  {
    id: 'purifier',
    name: 'Очиститель',
    room: 'Гостиная',
    icon: 'air',
    iconComponent: Wind,
    enabled: true,
    detail: 'Вкл. · тихий режим',
  },
  {
    id: 'coffee',
    name: 'Кофемашина',
    room: 'Кухня',
    icon: 'coffee',
    iconComponent: Coffee,
    enabled: true,
    detail: 'Вкл. · эспрессо',
  },
] as const;
