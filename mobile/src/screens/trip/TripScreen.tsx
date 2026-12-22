import { haversineMeters, StationMode, type LatLng } from '@chidock/shared/mobile';
import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openAppleMaps, TravelMode } from '@/services/appleMapsService';
import { openDivvy } from '@/services/divvyService';
import { useJourney } from '@/stores/journeyStore';
import { useDistanceUnit } from '@/stores/settingsStore';
import { useActiveTrip, useTripStore } from '@/stores/tripStore';
import type { DistanceUnit } from '@/types/distanceUnit';
import {
  HandoffTarget,
  NoticeKind,
  TripEventType,
  TripPhase,
  type ActiveTrip,
  type TripNotice,
} from '@/types/trip/tripTypes';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { formatClock, formatDistance, formatMinutes, minutes } from '@/utils/format';
import { distanceToNextRow, legProgress, type LegProgress } from '@/utils/trip/progress';
import { currentRowIndex, displaySteps, stepWindow } from '@/utils/trip/steps';
import {
  checkPhrase,
  noticeCopy,
  overline,
  stationCount,
  warningCopy,
} from '@/utils/trip/tripCopy';
import { ARRIVAL_RADIUS_METERS, startTrip } from '@/utils/trip/tripMachine';
import { dispatchTrip, startTripFromJourney, useTripController } from '@/hooks/useTripController';
import { useTripScene } from '@/hooks/map/useTripScene';
import { AppText } from '@/components/ui/AppText';
import { Banner, BannerTone, type BannerProps } from '@/components/ui/Banner';
import { Button, ButtonKind, ButtonSize } from '@/components/ui/Button';
import { IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';
import { PanelIconButton } from '@/components/ui/PanelIconButton';
import { StepList } from '@/components/trip/StepList';
import { stepIcons } from '@/components/trip/stepIcons';
import { TripBanner, TripBannerTone } from '@/components/trip/TripBanner';
import { TripProgressBar } from '@/components/trip/TripProgressBar';

type LegPhase = Exclude<TripPhase, TripPhase.Arrived>;

const legIndex: Record<LegPhase, 0 | 1 | 2> = {
  [TripPhase.WalkToPickup]: 0,
  [TripPhase.Ride]: 1,
  [TripPhase.WalkToDestination]: 2,
};

// Re-renders "re-checked 2 min ago" and arrival clocks while the rider stands still.
const CLOCK_TICK_MS = 15_000;

interface Action {
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
}

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

function useClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function noticeBanner(notice: TripNotice, trip: ActiveTrip): BannerProps {
  const { title, body } = noticeCopy(notice, trip);
  const dismiss = () => dispatchTrip({ type: TripEventType.NoticeDismissed });
  switch (notice.kind) {
    case NoticeKind.RidingConfirmed:
      return {
        tone: BannerTone.Riding,
        icon: IconName.Bike,
        title,
        body,
        actionLabel: 'OK',
        onAction: dismiss,
      };
    case NoticeKind.StationChanged:
      return {
        tone: BannerTone.Dropoff,
        icon: IconName.Refresh,
        title,
        body,
        actionLabel: 'Got it',
        onAction: dismiss,
      };
    case NoticeKind.ReplacementProposed:
      return {
        tone: BannerTone.Warning,
        icon: IconName.Warning,
        title,
        body,
        actionLabel: 'Switch',
        onAction: () => dispatchTrip({ type: TripEventType.ProposalAccepted, at: Date.now() }),
        linkLabel: notice.mode === StationMode.Dropoff ? 'Keep this dock' : 'Keep this station',
        onLink: () => dispatchTrip({ type: TripEventType.ProposalDeclined }),
      };
    case NoticeKind.NoReplacement:
      return {
        tone: BannerTone.Warning,
        icon: IconName.Warning,
        title,
        body,
        actionLabel: 'OK',
        onAction: dismiss,
      };
  }
}

function confirmEnd() {
  Alert.alert('End this trip?', undefined, [
    { text: 'Keep going', style: 'cancel' },
    {
      text: 'End trip',
      style: 'destructive',
      onPress: () => dispatchTrip({ type: TripEventType.Ended }),
    },
  ]);
}

function openHandoff(target: HandoffTarget, open: () => Promise<void>) {
  const { trip, session } = useTripStore.getState();
  if (!trip) return;
  // Persist before iOS can suspend ChiDock during the launch.
  dispatchTrip({ type: TripEventType.HandoffOpened, target });
  void open().catch(() => {
    if (useTripStore.getState().session !== session) return;
    dispatchTrip({ type: TripEventType.HandoffFailed, target, divvyOpened: trip.divvyOpened });
    const app = target === HandoffTarget.Divvy ? 'Divvy' : 'Apple Maps';
    Alert.alert(`Couldn't open ${app}`, 'Your trip is still active. Tap the button to try again.');
  });
}

interface TripActions {
  primary: Action;
  secondary: Action;
  retryUnlock: Action | null;
}

function tripActions(trip: ActiveTrip, phase: LegPhase): TripActions {
  const showPrimaryUnlock =
    phase === TripPhase.WalkToPickup ||
    (phase === TripPhase.Ride && trip.nearPickup && !trip.divvyOpened);
  const showRetryUnlock = phase === TripPhase.Ride && trip.nearPickup && trip.divvyOpened;
  const unlock: Action = {
    label: 'Unlock in Divvy',
    icon: IconName.Unlock,
    onPress: () => openHandoff(HandoffTarget.Divvy, openDivvy),
  };
  const navigate: Action =
    phase === TripPhase.Ride
      ? {
          label: showPrimaryUnlock ? 'Navigate' : 'Navigate by bike',
          icon: IconName.Locate,
          onPress: () =>
            openHandoff(HandoffTarget.AppleMaps, () =>
              openAppleMaps({ destination: point(trip.dropoff), mode: TravelMode.Cycling }),
            ),
        }
      : {
          label: 'Navigate',
          icon: IconName.Locate,
          onPress: () =>
            openHandoff(HandoffTarget.AppleMaps, () =>
              openAppleMaps({
                destination: point(
                  phase === TripPhase.WalkToPickup ? trip.pickup : trip.request.destination,
                ),
                mode: TravelMode.Walking,
              }),
            ),
        };
  const saved = trip.request.commuteId !== null;
  const save: Action = {
    label: saved ? 'Saved' : 'Save trip',
    icon: saved ? IconName.Check : IconName.Star,
    disabled: saved,
    onPress: () => router.push('/save-commute'),
  };
  return showPrimaryUnlock
    ? { primary: unlock, secondary: navigate, retryUnlock: null }
    : {
        primary: navigate,
        secondary: save,
        retryUnlock: showRetryUnlock ? unlock : null,
      };
}

function legHeader(
  trip: ActiveTrip,
  phase: LegPhase,
  progress: LegProgress,
  now: number,
  distanceUnit: DistanceUnit,
) {
  const arriveAt = `arrive ${formatClock(new Date(now + progress.remainingSeconds * 1000))}`;
  const header: Record<LegPhase, { title: string; details: (string | null)[] }> = {
    [TripPhase.WalkToPickup]: {
      title: trip.pickup.name,
      details: [
        stationCount(StationMode.Pickup, trip.pickup),
        checkPhrase(trip.checks.pickup, now),
        `${minutes(progress.remainingSeconds)} min away`,
      ],
    },
    [TripPhase.Ride]: {
      title: trip.dropoff.name,
      details: [
        stationCount(StationMode.Dropoff, trip.dropoff),
        checkPhrase(trip.checks.dropoff, now),
        arriveAt,
      ],
    },
    [TripPhase.WalkToDestination]: {
      title: trip.request.destination.label,
      details: [
        formatDistance(progress.remainingMeters, distanceUnit),
        formatMinutes(progress.remainingSeconds),
        arriveAt,
      ],
    },
  };
  return header[phase];
}

export function TripScreen() {
  const trip = useActiveTrip();
  const startable = useJourney(
    ({ request, selectedTrip }) =>
      request !== null && selectedTrip !== null && startTrip(selectedTrip, request, 0) !== null,
  );

  useEffect(() => {
    startTripFromJourney();
  }, []);

  if (!trip) {
    return startable ? null : <Redirect href="/" />;
  }
  // Arrival navigates to /arrived through the trip controller.
  if (trip.phase === TripPhase.Arrived) {
    return null;
  }
  return <Trip trip={trip} phase={trip.phase} />;
}

function Trip({ trip, phase }: { trip: ActiveTrip; phase: LegPhase }) {
  const position = useTripController();
  const distanceUnit = useDistanceUnit();
  const insets = useSafeAreaInsets();
  const now = useClock();
  useTripScene(trip, position);

  const index = legIndex[phase];
  const leg = trip.legs[index];
  const progress = useMemo(() => legProgress(leg, position), [leg, position]);
  const pickupName = trip.pickup.name;
  const dropoffName = trip.dropoff.name;
  const destinationName = trip.request.destination.label;
  const dropoffDocks = trip.dropoff.docks;
  const rows = useMemo(
    () =>
      displaySteps(
        leg,
        phase,
        { pickup: pickupName, dropoff: dropoffName, destination: destinationName },
        dropoffDocks,
      ),
    [leg, phase, pickupName, dropoffName, destinationName, dropoffDocks],
  );

  const atDock =
    phase === TripPhase.WalkToDestination &&
    position !== null &&
    haversineMeters(position, point(trip.dropoff)) <= ARRIVAL_RADIUS_METERS;
  const current = atDock ? 0 : currentRowIndex(rows, progress.segmentIndex);
  const currentRow = rows[current];
  const nextRow = rows[current + 1];
  const toNext = distanceToNextRow(
    progress.cumulative,
    nextRow ? Math.max(0, nextRow.pathIndex) : null,
    progress.alongMeters,
  );

  const { title, details } = legHeader(trip, phase, progress, now, distanceUnit);
  const newDropoff = phase === TripPhase.Ride && trip.replaced.dropoff;

  const warningMode = phase === TripPhase.Ride ? StationMode.Dropoff : StationMode.Pickup;
  const warning = trip.notice ? null : warningCopy(trip, now);

  const { primary, secondary, retryUnlock } = tripActions(trip, phase);

  return (
    <View className="flex-1" pointerEvents="box-none">
      <View
        className="gap-[10px] px-[16px]"
        style={{ paddingTop: insets.top + 4 }}
        pointerEvents="box-none"
      >
        {trip.notice ? (
          <Banner {...noticeBanner(trip.notice, trip)} />
        ) : atDock ? (
          <TripBanner
            tone={TripBannerTone.Dock}
            icon={IconName.Dock}
            title="Dock your bike"
            subtitle={`Ride done · ${formatMinutes(trip.legs[1].durationSeconds)}, ${formatDistance(trip.legs[1].distanceMeters, distanceUnit)}`}
          />
        ) : currentRow ? (
          <TripBanner
            tone={TripBannerTone.Maneuver}
            icon={stepIcons[currentRow.icon]}
            title={formatDistance(toNext, distanceUnit)}
            subtitle={currentRow.text}
          />
        ) : null}
        {warning ? (
          <Banner
            tone={BannerTone.Warning}
            icon={IconName.Warning}
            title={warning.title}
            body={warning.body}
            actionLabel="Recheck"
            onAction={() =>
              dispatchTrip({ type: TripEventType.RecheckRequested, mode: warningMode })
            }
          />
        ) : null}
      </View>
      <Panel>
        <TripProgressBar legs={trip.legs} current={index} fraction={progress.fraction} />
        <View className="flex-row items-start gap-[10px] px-[6px]">
          <View className="flex-1 gap-[2px]">
            <AppText
              variant={TextVariant.Overline}
              color={newDropoff ? colors.dropoffText : colors.accentText}
            >
              {overline(trip)}
            </AppText>
            <AppText variant={TextVariant.SheetTitle} numberOfLines={1} accessibilityRole="header">
              {title}
            </AppText>
            <AppText variant={TextVariant.Secondary}>
              {details.filter((detail) => detail !== null).join(' · ')}
            </AppText>
          </View>
          <PanelIconButton
            icon={IconName.Close}
            accessibilityLabel="End trip"
            onPress={confirmEnd}
          />
        </View>
        <StepList rows={stepWindow(rows, current)} />
        <View className="gap-[4px]">
          <View className="flex-row gap-[10px]">
            <View className="flex-1">
              <Button label={primary.label} icon={primary.icon} onPress={primary.onPress} />
            </View>
            <Button
              kind={ButtonKind.Secondary}
              label={secondary.label}
              icon={secondary.icon}
              disabled={secondary.disabled}
              onPress={secondary.onPress}
            />
          </View>
          {retryUnlock ? (
            <Button
              kind={ButtonKind.Text}
              size={ButtonSize.Compact}
              label={retryUnlock.label}
              icon={retryUnlock.icon}
              onPress={retryUnlock.onPress}
            />
          ) : null}
        </View>
      </Panel>
    </View>
  );
}
