import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react-native';
import {
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import type { ThemeColors } from '../../theme/colors';
import { AppText } from '../Typography';
import type { HomeDevice, RoomFilter } from './types';

type HomeDevicesProps = {
  theme: ThemeColors;
  devices: readonly HomeDevice[];
  roomFilters: readonly RoomFilter[];
  selectedRoom: RoomFilter;
  onSelectRoom: (room: RoomFilter) => void;
  onToggleDevice: (deviceId: string) => void;
  onAddDevice: () => void;
};

type DeviceSwitchProps = {
  theme: ThemeColors;
  enabled: boolean;
};

const GRID_GAP = 8;
const MIN_CARD_WIDTH = 160;

function DeviceSwitch({ theme, enabled }: DeviceSwitchProps) {
  const trackColor = enabled ? theme.background : theme.borderAccent;
  const thumbColor = enabled ? theme.primary : theme.iconMuted;

  return (
    <View
      style={[
        styles.switch,
        {
          backgroundColor: trackColor,
          borderColor: trackColor,
        },
      ]}
    >
      <View
        style={[
          styles.switchThumb,
          {
            backgroundColor: thumbColor,
            transform: [{ translateX: enabled ? 14 : 0 }],
          },
        ]}
      />
    </View>
  );
}

export function HomeDevices({
  theme,
  devices,
  roomFilters,
  selectedRoom,
  onSelectRoom,
  onToggleDevice,
  onAddDevice,
}: HomeDevicesProps) {
  const [gridWidth, setGridWidth] = useState(0);
  const visibleDevices =
    selectedRoom === 'Все'
      ? devices
      : devices.filter((device) => device.room === selectedRoom);
  const enabledCount = visibleDevices.filter((device) => device.enabled).length;
  const columnCount = useMemo(() => {
    if (gridWidth <= 0) return 2;
    return Math.max(
      1,
      Math.floor((gridWidth + GRID_GAP) / (MIN_CARD_WIDTH + GRID_GAP)),
    );
  }, [gridWidth]);
  const cardWidth = useMemo(() => {
    if (gridWidth <= 0) return undefined;
    return (gridWidth - GRID_GAP * (columnCount - 1)) / columnCount;
  }, [columnCount, gridWidth]);

  const handleGridLayout = (event: LayoutChangeEvent) => {
    setGridWidth(event.nativeEvent.layout.width);
  };

  return (
    <View style={styles.section}>
      <View style={styles.titleRow}>
        <View style={styles.titleCopy}>
          <AppText variant="sectionTitle" color={theme.textPrimary}>
            Устройства
          </AppText>
          <AppText
            variant="label"
            color={theme.textMuted}
            numberOfLines={1}
            style={styles.titleCount}
          >
            {enabledCount} вкл. / {visibleDevices.length}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Добавить устройство"
          onPress={onAddDevice}
          hitSlop={8}
        >
          <Plus color={theme.textPrimary} size={20} strokeWidth={2} />
        </Pressable>
      </View>

      <View style={styles.filters}>
        {roomFilters.map((room) => {
          const isSelected = selectedRoom === room;

          return (
            <Pressable
              key={room}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelectRoom(room)}
              style={[
                styles.filter,
                {
                  backgroundColor: isSelected
                    ? theme.primary
                    : theme.surface,
                  borderWidth: 0,
                },
              ]}
            >
              <AppText
                variant="bodySmall"
                color={isSelected ? theme.background : theme.textSecondary}
                style={styles.filterLabel}
              >
                {room}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.grid} onLayout={handleGridLayout}>
        {visibleDevices.map((device) => {
          const DeviceIcon = device.iconComponent;
          const isEnabledCard = device.enabled;

          return (
            <Pressable
              key={device.id}
              accessibilityRole="switch"
              accessibilityState={{ checked: device.enabled }}
              accessibilityLabel={`${device.name}: ${device.detail}`}
              onPress={() => onToggleDevice(device.id)}
              style={[
                styles.deviceCard,
                cardWidth ? { width: cardWidth } : null,
                {
                  backgroundColor: isEnabledCard
                    ? theme.primary
                    : theme.surface,
                  borderColor: isEnabledCard
                    ? theme.primary
                    : theme.border,
                  borderWidth: isEnabledCard ? 0 : 1,
                },
              ]}
            >
              <View style={styles.deviceTopRow}>
                <DeviceIcon
                  color={
                    isEnabledCard
                      ? theme.background
                      : theme.iconMuted
                  }
                  size={24}
                  strokeWidth={1.9}
                />
                <DeviceSwitch
                  theme={theme}
                  enabled={device.enabled}
                />
              </View>

              <View style={styles.deviceCopy}>
                <AppText
                  variant="caption"
                  color={
                    isEnabledCard
                      ? theme.surfaceAccent
                      : theme.textMuted
                  }
                  numberOfLines={1}
                  style={styles.deviceRoom}
                >
                  {device.room}
                </AppText>
                <AppText
                  variant="cardTitle"
                  color={
                    isEnabledCard
                      ? theme.background
                      : theme.textPrimary
                  }
                  numberOfLines={1}
                  style={styles.deviceName}
                >
                  {device.name}
                </AppText>
              </View>

              <AppText
                variant="bodySmall"
                color={
                  isEnabledCard
                    ? theme.surfaceAccent
                    : device.enabled
                      ? theme.textSecondary
                      : theme.textMuted
                }
                numberOfLines={1}
                style={styles.deviceDetail}
              >
                {device.detail}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    width: '100%',
    gap: 12,
  },
  titleRow: {
    height: 22,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
  },
  titleCount: {
    lineHeight: 14,
  },
  filters: {
    width: '100%',
    flexDirection: 'row',
    gap: 6,
  },
  filter: {
    flex: 1,
    minWidth: 72,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterLabel: {
    fontSize: 14,
    lineHeight: 14,
  },
  grid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  deviceCard: {
    height: 123.5,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'space-between',
    padding: 12,
  },
  deviceTopRow: {
    height: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  deviceCopy: {
    gap: 2,
  },
  deviceRoom: {
    lineHeight: 13,
  },
  deviceName: {
    lineHeight: 18,
  },
  deviceDetail: {
    lineHeight: 14,
  },
  switch: {
    width: 34,
    height: 20,
    borderRadius: 10,
    padding: 3,
  },
  switchThumb: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
});
