import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AppText } from '../Typography';
import type { MetricColorPickerProps } from './MetricColorPicker.types';

type HSV = {
  h: number;
  s: number;
  v: number;
};

type Size = {
  width: number;
  height: number;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

function hexToHsv(hex: string): HSV {
  const normalized = hex.trim().replace(/^#/, '');
  const safeHex = /^[\da-f]{6}$/i.test(normalized) ? normalized : '0091FF';
  const number = Number.parseInt(safeHex, 16);
  const r = ((number >> 16) & 255) / 255;
  const g = ((number >> 8) & 255) / 255;
  const b = (number & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;

  if (delta !== 0) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }

  return {
    h: (h + 360) % 360,
    s: max === 0 ? 0 : delta / max,
    v: max,
  };
}

function hsvToHex({ h, s, v }: HSV): string {
  const hue = ((h % 360) + 360) % 360;
  const chroma = v * s;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - chroma;

  let rgb: [number, number, number];
  if (hue < 60) rgb = [chroma, x, 0];
  else if (hue < 120) rgb = [x, chroma, 0];
  else if (hue < 180) rgb = [0, chroma, x];
  else if (hue < 240) rgb = [0, x, chroma];
  else if (hue < 300) rgb = [x, 0, chroma];
  else rgb = [chroma, 0, x];

  const channel = (value: number) =>
    Math.round(clamp(value + m, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${channel(rgb[0])}${channel(rgb[1])}${channel(rgb[2])}`.toUpperCase();
}

export default function MetricColorPicker({
  value,
  onChange,
  theme,
}: MetricColorPickerProps) {
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(value));
  const [surfaceSize, setSurfaceSize] = useState<Size>({ width: 0, height: 0 });
  const [hueSize, setHueSize] = useState<Size>({ width: 0, height: 24 });
  const hsvRef = useRef(hsv);
  const surfaceStart = useRef({ x: 0, y: 0 });
  const hueStart = useRef(0);

  useEffect(() => {
    const next = hexToHsv(value);
    hsvRef.current = next;
    setHsv(next);
  }, [value]);

  const emit = useCallback((next: HSV) => {
    hsvRef.current = next;
    setHsv(next);
    onChange(hsvToHex(next));
  }, [onChange]);

  const updateSurface = useCallback((x: number, y: number) => {
    if (!surfaceSize.width || !surfaceSize.height) return;
    const current = hsvRef.current;
    emit({
      ...current,
      s: clamp(x / surfaceSize.width, 0, 1),
      v: 1 - clamp(y / surfaceSize.height, 0, 1),
    });
  }, [emit, surfaceSize.height, surfaceSize.width]);

  const updateHue = useCallback((x: number) => {
    if (!hueSize.width) return;
    emit({
      ...hsvRef.current,
      h: clamp(x / hueSize.width, 0, 1) * 360,
    });
  }, [emit, hueSize.width]);

  const surfaceResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => {
      const { locationX, locationY } = event.nativeEvent;
      surfaceStart.current = { x: locationX, y: locationY };
      updateSurface(locationX, locationY);
    },
    onPanResponderMove: (_event, gesture) => {
      updateSurface(
        surfaceStart.current.x + gesture.dx,
        surfaceStart.current.y + gesture.dy,
      );
    },
  }), [updateSurface]);

  const hueResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => {
      hueStart.current = event.nativeEvent.locationX;
      updateHue(hueStart.current);
    },
    onPanResponderMove: (_event, gesture) => {
      updateHue(hueStart.current + gesture.dx);
    },
  }), [updateHue]);

  const hueColor = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const selectedColor = hsvToHex(hsv);

  const onSurfaceLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSurfaceSize({ width, height });
  };

  const onHueLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setHueSize({ width, height });
  };

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <AppText variant="caption" color={theme.textSecondary}>
          Насыщенность и яркость
        </AppText>
        <View
          onLayout={onSurfaceLayout}
          style={styles.saturationSurface}
          {...surfaceResponder.panHandlers}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Насыщенность и яркость цвета"
          accessibilityValue={{ text: selectedColor }}
        >
          {surfaceSize.width > 0 ? (
            <Svg
              pointerEvents="none"
              width={surfaceSize.width}
              height={surfaceSize.height}
              viewBox={`0 0 ${surfaceSize.width} ${surfaceSize.height}`}
            >
              <Defs>
                <LinearGradient id="metric-white-to-hue" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#FFFFFF" />
                  <Stop offset="100%" stopColor={hueColor} />
                </LinearGradient>
                <LinearGradient id="metric-clear-to-black" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor="#000000" stopOpacity="0" />
                  <Stop offset="100%" stopColor="#000000" stopOpacity="1" />
                </LinearGradient>
              </Defs>
              <Rect
                x={0}
                y={0}
                width={surfaceSize.width}
                height={surfaceSize.height}
                fill="url(#metric-white-to-hue)"
              />
              <Rect
                x={0}
                y={0}
                width={surfaceSize.width}
                height={surfaceSize.height}
                fill="url(#metric-clear-to-black)"
              />
            </Svg>
          ) : null}
          <View
            pointerEvents="none"
            style={[
              styles.selectionMarker,
              {
                backgroundColor: selectedColor,
                left: clamp(hsv.s * surfaceSize.width - 11, 0, Math.max(0, surfaceSize.width - 22)),
                top: clamp((1 - hsv.v) * surfaceSize.height - 11, 0, Math.max(0, surfaceSize.height - 22)),
              },
            ]}
          />
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="caption" color={theme.textSecondary}>
          Оттенок
        </AppText>
        <View
          onLayout={onHueLayout}
          style={styles.hueSurface}
          {...hueResponder.panHandlers}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Оттенок цвета"
          accessibilityValue={{ text: `${Math.round(hsv.h)} градусов` }}
        >
          {hueSize.width > 0 ? (
            <Svg
              pointerEvents="none"
              width={hueSize.width}
              height={hueSize.height}
              viewBox={`0 0 ${hueSize.width} ${hueSize.height}`}
            >
              <Defs>
                <LinearGradient id="metric-hue-spectrum" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#FF0000" />
                  <Stop offset="16.66%" stopColor="#FFFF00" />
                  <Stop offset="33.33%" stopColor="#00FF00" />
                  <Stop offset="50%" stopColor="#00FFFF" />
                  <Stop offset="66.66%" stopColor="#0000FF" />
                  <Stop offset="83.33%" stopColor="#FF00FF" />
                  <Stop offset="100%" stopColor="#FF0000" />
                </LinearGradient>
              </Defs>
              <Rect
                x={0}
                y={0}
                width={hueSize.width}
                height={hueSize.height}
                fill="url(#metric-hue-spectrum)"
              />
            </Svg>
          ) : null}
          <View
            pointerEvents="none"
            style={[
              styles.hueMarker,
              {
                left: clamp((hsv.h / 360) * hueSize.width - 10, 0, Math.max(0, hueSize.width - 20)),
              },
            ]}
          />
        </View>
      </View>

      <View style={styles.selectedRow}>
        <View
          style={[
            styles.selectedSwatch,
            { backgroundColor: selectedColor, borderColor: theme.border },
          ]}
        />
        <View style={styles.selectedText}>
          <AppText variant="label" color={theme.textPrimary}>
            Выбранный цвет
          </AppText>
          <AppText variant="caption" color={theme.textMuted}>
            {selectedColor}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 20,
    paddingTop: 8,
  },
  section: {
    gap: 8,
  },
  saturationSurface: {
    height: 210,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  selectionMarker: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.4,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  hueSurface: {
    height: 26,
    borderRadius: 13,
    overflow: 'hidden',
    backgroundColor: '#FF0000',
  },
  hueMarker: {
    position: 'absolute',
    top: 0,
    width: 20,
    height: 26,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'transparent',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  selectedRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  selectedSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
  },
  selectedText: {
    gap: 2,
  },
});
