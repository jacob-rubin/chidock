import { View } from 'react-native';
import { SelectionWarning, StationMode, type Station, type Trip } from '@/services/api/types';
import { useDistanceUnit } from '@/stores/settingsStore';
import { formatClock, formatDistance, formatMinutes } from '@/utils/format';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Banner, BannerTone } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';
import { PanelIconButton } from '@/components/ui/PanelIconButton';
import { StarButton } from '@/components/savedPlaces/StarButton';
import { stationCardLines } from '@/utils/results/stationCardLines';
import { StationCard } from './StationCard';
import { ResultViewKind, warningCopy, type ResultView } from '@/utils/results/resultView';

const warningModes: Record<SelectionWarning, StationMode> = {
  [SelectionWarning.LowAvailabilityPickup]: StationMode.Pickup,
  [SelectionWarning.FarPickup]: StationMode.Pickup,
  [SelectionWarning.LowAvailabilityDropoff]: StationMode.Dropoff,
  [SelectionWarning.FarDropoff]: StationMode.Dropoff,
};

const overlines: Record<StationMode, string> = {
  [StationMode.Pickup]: 'Pickup',
  [StationMode.Dropoff]: 'Dropoff',
};

export interface StationsPanelProps {
  trip: Trip;
  destinationLabel: string;
  view: ResultView;
  minBikes: number;
  minDocks: number;
  stale: boolean;
  now: Date;
  saved: boolean;
  onToggleSave: () => void;
  onSeeRoute: () => void;
  onClose: () => void;
}

/** Ready and warning results: the pickup and dropoff cards. */
export function StationsPanel({
  trip,
  destinationLabel,
  view,
  minBikes,
  minDocks,
  stale,
  now,
  saved,
  onToggleSave,
  onSeeRoute,
  onClose,
}: StationsPanelProps) {
  const unit = useDistanceUnit();
  const warnings = trip.warnings as SelectionWarning[];
  const warnedModes = new Set(warnings.map((warning) => warningModes[warning]));
  const warning = view.kind === ResultViewKind.Warning;
  const plain = !warning;
  const firstWalk = trip.legs[0];
  const lastWalk = trip.legs[trip.legs.length - 1];

  const card = (mode: StationMode, station: Station, walkLine: string | null) => {
    const lines = stationCardLines(station, mode, now);
    const warned = warnedModes.has(mode);
    const countColor = stale ? colors.textTertiary : warned ? colors.warning : undefined;
    return (
      <StationCard
        mode={mode}
        overline={overlines[mode]}
        name={station.name}
        walkLine={walkLine}
        detail={lines.detail}
        count={lines.count}
        unit={lines.unit}
        countColor={countColor}
        showIcon={plain}
      />
    );
  };

  const pickupWalk = firstWalk
    ? `${formatMinutes(firstWalk.durationSeconds)} walk · ${formatDistance(firstWalk.distanceMeters, unit)}`
    : null;

  const dropoffWalk = lastWalk
    ? `${formatMinutes(lastWalk.durationSeconds)} walk to ${destinationLabel} · ${formatDistance(lastWalk.distanceMeters, unit)}`
    : null;

  const arrival = formatClock(new Date(now.getTime() + trip.totals.durationSeconds * 1000));
  const routeLabel = warning ? 'See route anyway' : 'See route';

  return (
    <Panel>
      {plain ? (
        <View className="flex-row items-start gap-[12px] px-[6px] pt-[10px]">
          <View className="flex-1 gap-[2px]">
            <AppText variant={TextVariant.SheetTitle} accessibilityRole="header" numberOfLines={1}>
              {destinationLabel}
            </AppText>
            <AppText variant={TextVariant.Secondary}>
              {`${formatMinutes(trip.totals.durationSeconds)} by bike · arrive ${arrival}`}
            </AppText>
          </View>
          <PanelIconButton icon={IconName.Close} accessibilityLabel="Close" onPress={onClose} />
        </View>
      ) : null}
      {warnings.map((item) => {
        const { lead, rest } = warningCopy(item, {
          minBikes,
          minDocks,
          destinationLabel,
        });
        return (
          <Banner
            key={item}
            tone={BannerTone.Warning}
            icon={IconName.Warning}
            title={lead}
            body={rest}
          />
        );
      })}
      {trip.pickup && (!warning || warnedModes.has(StationMode.Pickup))
        ? card(StationMode.Pickup, trip.pickup, pickupWalk)
        : null}
      {trip.dropoff && (!warning || warnedModes.has(StationMode.Dropoff))
        ? card(StationMode.Dropoff, trip.dropoff, dropoffWalk)
        : null}
      <View className="flex-row items-center gap-[10px]">
        <View className="flex-1">
          <Button
            label={routeLabel}
            trailingIcon={plain ? IconName.Chevron : undefined}
            onPress={onSeeRoute}
          />
        </View>
        <StarButton saved={saved} onPress={onToggleSave} />
      </View>
    </Panel>
  );
}
