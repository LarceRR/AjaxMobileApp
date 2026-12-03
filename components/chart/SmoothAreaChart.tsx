import { useCallback, useId, useMemo, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { buildMonotoneCubicPath, closeAreaPath } from './smoothPath';
import type { ChartPoint } from './types';

const CHART_HEIGHT = 148;
const POINT_RADIUS = 5;
const PAD_TOP = 16;
const PAD_BOTTOM = 12;

type SmoothAreaChartProps = {
  points: readonly ChartPoint[];
  color: string;
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onInteractionChange?: (active: boolean) => void;
};

export function SmoothAreaChart({
  points,
  color,
  selectedIndex,
  onSelectIndex,
  onInteractionChange,
}: SmoothAreaChartProps) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [width, setWidth] = useState(0);

  const geometry = useMemo(() => {
    if (width <= 0 || points.length === 0) return null;

    const values = points.map((point) => point.value);
    const min = Math.min(...values);
    const max = Math.max(...values);

    if (min === max) {
      const center = PAD_TOP + (CHART_HEIGHT - PAD_TOP - PAD_BOTTOM) / 2;
      const innerWidth = Math.max(1, width);
      const lastIndex = Math.max(1, points.length - 1);
      const mapped = points.map((point, index) => ({
        x: (index / lastIndex) * innerWidth,
        y: center,
      }));
      const linePath = buildMonotoneCubicPath(mapped);
      const areaPath = closeAreaPath(linePath, mapped, CHART_HEIGHT);
      return { mapped, linePath, areaPath };
    }

    const span = max - min;
    const innerWidth = Math.max(1, width);
    const innerHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
    const lastIndex = Math.max(1, points.length - 1);
    const mapped = points.map((point, index) => ({
      x: (index / lastIndex) * innerWidth,
      y: PAD_TOP + (1 - (point.value - min) / span) * innerHeight,
    }));
    const linePath = buildMonotoneCubicPath(mapped);
    const areaPath = closeAreaPath(linePath, mapped, CHART_HEIGHT);
    return { mapped, linePath, areaPath };
  }, [points, width]);

  const indexFromLocationX = useCallback((locationX: number) => {
    if (width <= 0 || points.length <= 1) return 0;
    const usableWidth = width;
    const ratio = Math.min(
      1,
      Math.max(0, locationX / usableWidth),
    );
    return Math.round(ratio * (points.length - 1));
  }, [points.length, width]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Claim the touch immediately so the parent ScrollView cannot take over.
        onStartShouldSetPanResponder: () => points.length > 0,
        onPanResponderGrant: (event) => {
          onInteractionChange?.(true);
          const index = indexFromLocationX(event.nativeEvent.locationX);
          if (index !== selectedIndex) onSelectIndex(index);
        },
        onPanResponderMove: (event) => {
          const index = indexFromLocationX(event.nativeEvent.locationX);
          if (index !== selectedIndex) onSelectIndex(index);
        },
        onPanResponderRelease: (event) => {
          const index = indexFromLocationX(event.nativeEvent.locationX);
          if (index !== selectedIndex) onSelectIndex(index);
          onInteractionChange?.(false);
        },
        onPanResponderTerminate: () => onInteractionChange?.(false),
        onPanResponderTerminationRequest: () => false,
      }),
    [indexFromLocationX, onInteractionChange, onSelectIndex, points.length, selectedIndex],
  );

  const selectedPoint =
    geometry?.mapped[Math.min(selectedIndex, geometry.mapped.length - 1)];
  return (
    <View
      style={styles.frame}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessibilityRole="adjustable"
      accessibilityLabel="Интерактивный график"
      accessibilityActions={[
        { name: 'increment', label: 'Следующая точка' },
        { name: 'decrement', label: 'Предыдущая точка' },
      ]}
      onAccessibilityAction={(event) => {
        const next =
          event.nativeEvent.actionName === 'increment'
            ? Math.min(selectedIndex + 1, points.length - 1)
            : Math.max(selectedIndex - 1, 0);
        if (next !== selectedIndex) onSelectIndex(next);
      }}
      {...panResponder.panHandlers}
    >
      {points.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Нет данных за выбранный период</Text>
        </View>
      ) : width > 0 && geometry ? (
        <>
          <Svg width={width} height={CHART_HEIGHT}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.42} />
                <Stop offset="0.55" stopColor={color} stopOpacity={0.14} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={geometry.areaPath} fill={`url(#${gradientId})`} />
            <Path
              d={geometry.linePath}
              fill="none"
              stroke={color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {selectedPoint ? (
              <Line
                x1={selectedPoint.x}
                y1={PAD_TOP}
                x2={selectedPoint.x}
                y2={CHART_HEIGHT}
                stroke={color}
                strokeOpacity={0.28}
                strokeWidth={1}
              />
            ) : null}
            {points.length <= 31
              ? geometry.mapped.map((point, index) => (
                  <Circle
                    key={index}
                    cx={point.x}
                    cy={point.y}
                    r={index === selectedIndex ? POINT_RADIUS : POINT_RADIUS / 2}
                    fill={color}
                  />
                ))
              : selectedPoint
                ? (
                    <Circle
                      cx={selectedPoint.x}
                      cy={selectedPoint.y}
                      r={POINT_RADIUS}
                      fill={color}
                    />
                  )
                : null}
          </Svg>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    height: CHART_HEIGHT,
  },
  empty: {
    height: CHART_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#777',
  },
});
