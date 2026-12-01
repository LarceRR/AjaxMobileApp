import * as LucideIcons from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import type { ThemeColors } from '../../theme/colors';

export type MetricIconOption = {
  value: string;
  label: string;
  Icon: LucideIcon;
};

function toKebabCase(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

const iconExports = LucideIcons as unknown as Record<string, unknown>;
const iconEntries = Object.entries(iconExports)
  .filter(([name, value]) => {
    const isComponent =
      typeof value === 'function' ||
      (typeof value === 'object' &&
        value !== null &&
        'render' in value &&
        typeof value.render === 'function');
    return (
      isComponent &&
      /^[A-Z]/.test(name) &&
      name !== 'Icon' &&
      name !== 'LucideIcon' &&
      name !== 'createLucideIcon'
    );
  })
  .map(([exportName, component]) => {
    const baseName = exportName.replace(/^Lucide/, '').replace(/Icon$/, '');
    return {
      value: toKebabCase(baseName),
      label: baseName.replace(/([a-z0-9])([A-Z])/g, '$1 $2'),
      Icon: component as LucideIcon,
    };
  })
  .filter((item, index, all) =>
    item.value.length > 0 && all.findIndex((candidate) => candidate.value === item.value) === index
  )
  .sort((left, right) => left.value.localeCompare(right.value));

export const METRIC_ICON_OPTIONS = iconEntries;

const ICONS: Record<string, LucideIcon> = Object.fromEntries(
  METRIC_ICON_OPTIONS.map((item) => [item.value, item.Icon]),
);

export function getMetricIcon(icon: string): LucideIcon {
  return ICONS[icon] ?? ICONS[icon.toLowerCase()] ?? (LucideIcons.Gauge as LucideIcon);
}

export function getMetricTint(color: string, theme: ThemeColors): string {
  if (color === 'info') return theme.info;
  if (color === 'success') return theme.success;
  if (color === 'warn') return theme.warn;
  if (color === 'primary') return theme.primary;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toUpperCase();
  return theme.primary;
}
