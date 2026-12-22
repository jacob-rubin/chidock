import { Pressable, View } from 'react-native';
import { SelectionWarning, StationMode, type Station, type Trip } from '@/services/api/types';
import { useDistanceUnit } from '@/stores/settingsStore';
import { formatClock, formatDistance, formatMinutes } from '@/utils/format';
import type { JourneyRequest } from '@/types/journeyTypes';
import { commuteIconStyles } from '@/components/commute/iconStyles';
import { commuteIcon } from '@/utils/commutes/commuteName';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Banner, BannerTone } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Icon, IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';
import { reportAge, stationCardLines } from '@/utils/results/stationCardLines';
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
  request: JourneyRequest;
  view: ResultView;
  minBikes: number;
  minDocks: number;
  stale: boolean;
  now: Date;
  onSeeRoute: () => void;
  onClose: () => void;
  onStartHere: () => void;
}

/** Ready, warning, and commute-away results: the pickup and dropoff cards. */
export function StationsPanel({
  trip,
  request,
  view,
  minBikes,
  minDocks,
  stale,
  now,
  onSeeRoute,
  onClose,
  onStartHere,
}: StationsPanelProps) {
  const unit = useDistanceUnit();
  const { origin, destination } = request;
  const warnings = trip.warnings as SelectionWarning[];
  const warnedModes = new Set(warnings.map((warning) => warningModes[warning]));
  const warning = view.kind === ResultViewKind.Warning;
  const away = view.commuteAway;
  const plain = !warning && !away;
  const firstWalk = trip.legs[0];
  const lastWalk = trip.legs[trip.legs.length - 1];

  const card = (mode: StationMode, station: Station, walkLine: string | null, compact = false) => {
    const lines = stationCardLines(station, mode, now);
    const warned = warnedModes.has(mode);
    const countColor = stale ? colors.textTertiary : warned ? colors.warning : undefined;
    return (
      <StationCard
        mode={mode}
        overline={
          mode === StationMode.Pickup && away ? `Pickup near ${origin.label}` : overlines[mode]
        }
        name={station.name}
        walkLine={walkLine}
        detail={compact ? null : lines.detail}
        count={lines.count}
        unit={lines.unit}
        countColor={countColor}
        showIcon={plain}
      />
    );
  };

  const pickupWalk = (station: Station) => {
    if (!firstWalk) {
      return null;
    }
    return away
      ? `${formatMinutes(firstWalk.durationSeconds)} walk from ${origin.label} · ${reportAge(station, now)}`
      : `${formatMinutes(firstWalk.durationSeconds)} walk · ${formatDistance(firstWalk.distanceMeters, unit)}`;
  };

  const dropoffWalk = lastWalk
    ? `${formatMinutes(lastWalk.durationSeconds)} walk to ${destination.label} · ${formatDistance(lastWalk.distanceMeters, unit)}`
    : null;

  const arrival = formatClock(new Date(now.getTime() + trip.totals.durationSeconds * 1000));
  const routeLabel = warning
    ? 'See route anyway'
    : away
      ? `See route from ${origin.label}`
      : 'See route';

  return (
    <Panel>
      {plain ? (
        <View className="flex-row items-start gap-[12px] px-[6px] pt-[10px]">
          <View className="flex-1 gap-[2px]">
            <AppText variant={TextVariant.SheetTitle} accessibilityRole="header" numberOfLines={1}>
              {destination.label}
            </AppText>
            <AppText variant={TextVariant.Secondary}>
              {`${formatMinutes(trip.totals.durationSeconds)} by bike · arrive ${arrival}`}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            hitSlop={8}
            className="h-[32px] w-[32px] items-center justify-center rounded-[16px] bg-fillControl active:opacity-70"
          >
            <Icon name={IconName.Close} size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}
      {away ? (
        <Banner
          tone={BannerTone.Info}
          icon={commuteIconStyles[commuteIcon(origin.label)].icon}
          title={`Pickup is near ${origin.label},`}
          body={`where this commute starts. You're ${formatDistance(away.distanceMeters, unit)} away.`}
          linkLabel="Start from my location instead"
          onLink={onStartHere}
        />
      ) : null}
      {warnings.map((item) => {
        const { lead, rest } = warningCopy(item, {
          minBikes,
          minDocks,
          destinationLabel: destination.label,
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
        ? card(StationMode.Pickup, trip.pickup, pickupWalk(trip.pickup))
        : null}
      {trip.dropoff && (!warning || warnedModes.has(StationMode.Dropoff))
        ? card(StationMode.Dropoff, trip.dropoff, away ? null : dropoffWalk, Boolean(away))
        : null}
      <Button
        label={routeLabel}
        trailingIcon={plain ? IconName.Chevron : undefined}
        onPress={onSeeRoute}
      />
    </Panel>
  );
}
