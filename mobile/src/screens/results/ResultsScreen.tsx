import { SERVICE_AREA_RADIUS_METERS } from '@chidock/shared/mobile';
import { Redirect, router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useResultsScene } from '@/hooks/map/useResultsScene';
import { useTripPlan } from '@/hooks/queries/useTripPlan';
import { ApiFailureKind, toApiFailure } from '@/services/api/errors';
import type { Trip } from '@/services/api/types';
import { formatAge, formatClock, formatDistance, formatMinutes } from '@/utils/format';
import { openAppleMaps, TravelMode } from '@/services/appleMapsService';
import { currentLocationOrigin } from '@/utils/journey/currentLocationOrigin';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import {
  useCurrentPosition,
  useIsOutsideChicago,
  useLocationPermission,
} from '@/stores/locationStore';
import { useDistanceUnit, useSettings } from '@/stores/settingsStore';
import { LocationPermission } from '@/types/locationPermission';
import { colors } from '@/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { Banner, BannerTone } from '@/components/ui/Banner';
import { IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';
import { ServerErrorCard } from '@/components/ui/ServerErrorCard';
import { NoticePanel } from '@/components/results/NoticePanel';
import { StationsPanel } from '@/components/results/StationsPanel';
import { TripTopBar } from '@/components/trip/TripTopBar';
import { ResultViewKind, resultViewFor, type ResultView } from '@/utils/results/resultView';

const WALK_INSTEAD_BODY =
  "The best pickup and the best dropoff are the same station, so a bike wouldn't save you any time.";

function withDetail({ label, detail }: { label: string; detail: string | null }): string {
  return detail ? `${label} · ${detail}` : label;
}

/** Apple Maps starts from the rider's location when the trip does. */
function directionsRequest({ origin, destination }: JourneyRequest, mode?: TravelMode) {
  return {
    destination,
    source: origin.kind === OriginKind.CurrentLocation ? undefined : origin,
    mode,
  };
}

export function ResultsScreen() {
  const request = useJourney((state) => state.request);
  // Close clears the request while the screen leaves; keep drawing the last one until then.
  const [shown, setShown] = useState(request);
  if (request && request !== shown) {
    setShown(request);
  }

  const current = request ?? shown;
  if (!current) {
    return <Redirect href="/" />;
  }
  return <Results request={current} />;
}

interface ResultsProps {
  request: JourneyRequest;
}

function Results({ request }: ResultsProps) {
  const minBikes = useSettings((state) => state.minBikes);
  const minDocks = useSettings((state) => state.minDocks);
  const distanceUnit = useDistanceUnit();
  const position = useCurrentPosition();
  const permission = useLocationPermission();
  const outsideChicago = useIsOutsideChicago();
  const plan = useTripPlan(request, minBikes, minDocks);

  const failure = plan.isError ? toApiFailure({ thrown: plan.error }) : null;
  const trip = failure ? null : (plan.data ?? null);
  const view = trip ? resultViewFor(trip, request, position) : null;
  const unreachable = failure !== null && failure.kind !== ApiFailureKind.NoUsableStation;
  useResultsScene({ request, trip, view, dimmed: unreachable });
  const stale = trip?.snapshot.stale ?? false;
  const refetch = () => void plan.refetch();

  const searchAgain = () => {
    const canStartHere =
      permission === LocationPermission.Granted &&
      !outsideChicago &&
      view?.kind !== ResultViewKind.OriginOutside;
    router.push(canStartHere ? '/search' : '/plan');
  };

  const seeRoute = (selected: Trip) => {
    useJourney.getState().selectTrip({ trip: selected, minBikes, minDocks, plannedAt: new Date() });
    router.push('/route');
  };

  const close = () => {
    router.dismissTo('/');
    useJourney.getState().clear();
  };

  const startHere = () => {
    if (position) {
      useJourney.getState().setRequest({
        origin: currentLocationOrigin(position),
        destination: request.destination,
        commuteId: request.commuteId,
      });
    }
  };

  const openDirections = () => void openAppleMaps(directionsRequest(request));

  const panelFor = (loaded: Trip, loadedView: ResultView): ReactNode => {
    const now = new Date();
    const stations = () => (
      <StationsPanel
        trip={loaded}
        request={request}
        view={loadedView}
        minBikes={minBikes}
        minDocks={minDocks}
        stale={stale}
        now={now}
        onSeeRoute={() => seeRoute(loaded)}
        onClose={close}
        onStartHere={startHere}
      />
    );
    const panels: Record<ResultViewKind, () => ReactNode> = {
      [ResultViewKind.Ready]: stations,
      [ResultViewKind.Warning]: stations,
      [ResultViewKind.WalkInstead]: () => (
        <NoticePanel
          icon={IconName.Walk}
          title={`Just walk — ${formatMinutes(loaded.totals.durationSeconds)}`}
          subtitle={`${formatDistance(loaded.totals.distanceMeters, distanceUnit)} · arrive ${formatClock(
            new Date(now.getTime() + loaded.totals.durationSeconds * 1000),
          )}`}
          body={WALK_INSTEAD_BODY}
          primary={{
            label: 'Walk with Apple Maps',
            icon: IconName.Locate,
            onPress: () => void openAppleMaps(directionsRequest(request, TravelMode.Walking)),
          }}
          secondary={{ label: 'Pick another destination', onPress: searchAgain }}
        />
      ),
      [ResultViewKind.DestinationOutside]: () => (
        <NoticePanel
          icon={IconName.PinOff}
          title="No stations out there"
          subtitle={withDetail(request.destination)}
          body={`This destination is outside the bike-share service area. There's no station within ${formatDistance(SERVICE_AREA_RADIUS_METERS, distanceUnit)} of it, so there's nowhere to dock.`}
          primary={{ label: 'Search somewhere else', icon: IconName.Search, onPress: searchAgain }}
          secondary={{ label: 'Get directions in Apple Maps', onPress: openDirections }}
        />
      ),
      [ResultViewKind.OriginOutside]: () => (
        <NoticePanel
          icon={IconName.PinOff}
          title="No stations near your start"
          subtitle={withDetail(request.origin)}
          body={`Your starting point is outside the bike-share service area. There's no station within ${formatDistance(SERVICE_AREA_RADIUS_METERS, distanceUnit)} of it, so there's nowhere to pick up a bike.`}
          primary={{ label: 'Search somewhere else', icon: IconName.Search, onPress: searchAgain }}
          secondary={{ label: 'Get directions in Apple Maps', onPress: openDirections }}
        />
      ),
    };
    return panels[loadedView.kind]();
  };

  let content: ReactNode;
  if (failure?.kind === ApiFailureKind.NoUsableStation) {
    content = (
      <NoticePanel
        icon={IconName.Warning}
        title="No bikes or docks right now"
        body="Every station near this trip is empty, full, or offline. Try again in a few minutes."
        primary={{ label: 'Try again', icon: IconName.Refresh, onPress: refetch }}
      />
    );
  } else if (failure) {
    content = (
      <View className="flex-1 justify-center px-[24px]" pointerEvents="box-none">
        <ServerErrorCard failure={failure} onRetry={refetch} retrying={plan.isFetching} />
      </View>
    );
  } else if (trip && view) {
    content = panelFor(trip, view);
  } else {
    content = (
      <Panel>
        <View className="flex-row items-center justify-center gap-[10px] py-[18px]">
          <ActivityIndicator color={colors.textSecondary} />
          <AppText color={colors.textSecondary}>Finding stations…</AppText>
        </View>
      </Panel>
    );
  }

  return (
    <View className="flex-1" pointerEvents="box-none">
      <View className="gap-[10px]" pointerEvents="box-none">
        <TripTopBar request={request} onBack={() => router.back()} />
        {stale && trip ? (
          <View className="px-[16px]" pointerEvents="box-none">
            <Banner
              tone={BannerTone.Warning}
              icon={IconName.Clock}
              title="Data may be outdated"
              body={`Station counts last updated ${formatAge(trip.snapshot.ageSeconds)}`}
              actionIcon={IconName.Refresh}
              actionAccessibilityLabel="Refresh station data"
              onAction={refetch}
            />
          </View>
        ) : null}
      </View>
      {content}
    </View>
  );
}
