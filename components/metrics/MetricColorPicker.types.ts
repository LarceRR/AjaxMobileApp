import type { ThemeColors } from '../../theme/colors';

export type MetricColorPickerProps = {
  value: string;
  onChange: (color: string) => void;
  theme: ThemeColors;
};
