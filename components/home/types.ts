import type { LucideIcon } from 'lucide-react-native';

export type HomeMetricIcon = 'temperature' | 'humidity' | 'energy';

export type HomeMetric = {
  id: string;
  icon: HomeMetricIcon;
  value: string;
  label: string;
};

export type ScenarioIcon = 'chair' | 'house' | 'moon';

export type QuickScenario = {
  id: string;
  title: string;
  icon: ScenarioIcon;
};

export type RoomFilter = 'Все' | 'Гостиная' | 'Спальня' | 'Кухня';

export type DeviceIcon = 'light' | 'climate' | 'lamp' | 'air' | 'coffee';

export type HomeDevice = {
  id: string;
  name: string;
  room: Exclude<RoomFilter, 'Все'>;
  icon: DeviceIcon;
  iconComponent: LucideIcon;
  enabled: boolean;
  detail: string;
};

