import { Pressable, StyleSheet, View } from 'react-native';
import { SelectionWarning, StationMode, type Station, type Trip } from '@/lib/api/types';
import { formatClock, formatDistance, formatMinutes } from '@/lib/format';
import type { JourneyRequest } from '@/lib/journey/journey';
import { commuteIconStyles } from '@/features/settings/CommuteRow';
import { commuteIcon } from '@/lib/storage/commuteRules';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Banner, BannerTone } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Icon, IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';
import { reportAge, stationCardLines } from './format';
import { StationCard } from './StationCard';
import { ResultViewKind, warningCopy, type ResultView } from './view';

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
      : `${formatMinutes(firstWalk.durationSeconds)} walk · ${formatDistance(firstWalk.distanceMeters)}`;
  };

  const dropoffWalk = lastWalk
    ? `${formatMinutes(lastWalk.durationSeconds)} walk to ${destination.label} · ${formatDistance(lastWalk.distanceMeters)}`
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
        <View style={styles.header}>
          <View style={styles.headerText}>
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
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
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
          body={`where this commute starts. You're ${formatDistance(away.distanceMeters)} away.`}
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

const styles = StyleSheet.create({
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 6,
    paddingTop: 10,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  close: {
    alignItems: 'center',
    backgroundColor: colors.fillControl,
    borderRadius: layout.closeButtonSize / 2,
    height: layout.closeButtonSize,
    justifyContent: 'center',
    width: layout.closeButtonSize,
  },
  pressed: {
    opacity: 0.7,
  },
});
