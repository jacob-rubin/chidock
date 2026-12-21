import { View } from 'react-native';
import type { TripLeg } from '@/services/api/types';

export interface TripProgressBarProps {
  legs: readonly TripLeg[];
  /** Index of the leg in progress; legs.length once every leg is done. */
  current: number;
  /** How far along the current leg the rider is, 0 to 1. */
  fraction: number;
}

/** One segment per leg, sized by its time and filled as the rider goes. */
export function TripProgressBar({ legs, current, fraction }: TripProgressBarProps) {
  return (
    <View className="flex-row gap-[4px] px-[6px] pt-[4px]">
      {legs.map((leg, index) => {
        const filled = index < current ? 1 : index === current ? fraction : 0;
        return (
          <View
            key={index}
            className="h-[4px] overflow-hidden rounded-full bg-fillControl"
            style={{ flex: Math.max(1, leg.durationSeconds) }}
          >
            <View className="h-full rounded-full bg-accent" style={{ width: `${filled * 100}%` }} />
          </View>
        );
      })}
    </View>
  );
}
