import { Redirect, router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ApiFailureKind, toApiFailure } from '@/lib/api/errors';
import { useSnapshotAge } from '@/lib/api/snapshotStatus';
import type { Trip } from '@/lib/api/types';
import { formatAge, formatClock, formatDistance, formatMinutes } from '@/lib/format';
import { appleMapsDirectionsUrl, openAppleMaps, TravelMode } from '@/lib/handoff/appleMaps';
import {
  currentLocationOrigin,
  OriginKind,
  useJourney,
  type JourneyRequest,
} from '@/lib/journey/journey';
import { LocationPermission, useLocationPermission } from '@/lib/location/permission';
import { useCurrentPosition } from '@/lib/location/position';
import { useSelectedTrip } from '@/lib/journey/selectedTrip';
import { useSettings } from '@/lib/storage/settingsStore';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { AppText } from '@/components/ui/AppText';
import { Banner, BannerTone } from '@/components/ui/Banner';
import { IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';
import { ServerErrorCard } from '@/components/ui/ServerErrorCard';
import { NoticePanel } from './NoticePanel';
import { useResultsScene } from './scene';
import { StationsPanel } from './StationsPanel';
import { TripTopBar } from './TripTopBar';
import { useTripPlan } from './useTripPlan';
import { ResultViewKind, resultViewFor, type ResultView } from './view';

const WALK_INSTEAD_BODY =
  "The best pickup and the best dropoff are the same station, so a bike wouldn't save you any time.";

function withDetail({ label, detail }: { label: string; detail: string | null }): string {
  return detail ? `${label} · ${detail}` : label;
}

/** Apple Maps starts from the rider's location when the trip does. */
function directionsUrl({ origin, destination }: JourneyRequest, mode?: TravelMode): string {
  return appleMapsDirectionsUrl({
    destination,
    source: origin.kind === OriginKind.CurrentLocation ? undefined : origin,
    mode,
  });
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
  const position = useCurrentPosition();
  const permission = useLocationPermission().status;
  const snapshotAge = useSnapshotAge();
  const plan = useTripPlan(request, minBikes, minDocks);

  const failure = plan.isError ? toApiFailure({ thrown: plan.error }) : null;
  const trip = failure ? null : (plan.data ?? null);
  const view = trip ? resultViewFor(trip, request, position) : null;
  const unreachable = failure !== null && failure.kind !== ApiFailureKind.NoUsableStation;
  useResultsScene({ request, trip, view, dimmed: unreachable });

  const stale = trip !== null && (snapshotAge?.stale ?? trip.snapshot.stale);
  const refetch = () => void plan.refetch();

  const searchAgain = () =>
    router.push(permission === LocationPermission.Granted ? '/search' : '/plan');

  const seeRoute = (selected: Trip) => {
    useSelectedTrip
      .getState()
      .select({ request, trip: selected, minBikes, minDocks, plannedAt: new Date() });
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

  const openDirections = () => void openAppleMaps(directionsUrl(request));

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
          subtitle={`${formatDistance(loaded.totals.distanceMeters)} · arrive ${formatClock(
            new Date(now.getTime() + loaded.totals.durationSeconds * 1000),
          )}`}
          body={WALK_INSTEAD_BODY}
          primary={{
            label: 'Walk with Apple Maps',
            icon: IconName.Locate,
            onPress: () => void openAppleMaps(directionsUrl(request, TravelMode.Walking)),
          }}
          secondary={{ label: 'Pick another destination', onPress: searchAgain }}
        />
      ),
      [ResultViewKind.DestinationOutside]: () => (
        <NoticePanel
          icon={IconName.PinOff}
          title="No stations out there"
          subtitle={withDetail(request.destination)}
          body="This destination is outside the bike-share service area. There's no station within 1.5 km of it, so there's nowhere to dock."
          primary={{ label: 'Search somewhere else', icon: IconName.Search, onPress: searchAgain }}
          secondary={{ label: 'Get directions in Apple Maps', onPress: openDirections }}
        />
      ),
      [ResultViewKind.OriginOutside]: () => (
        <NoticePanel
          icon={IconName.PinOff}
          title="No stations near your start"
          subtitle={withDetail(request.origin)}
          body="Your starting point is outside the bike-share service area. There's no station within 1.5 km of it, so there's nowhere to pick up a bike."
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
      <View style={styles.center} pointerEvents="box-none">
        <ServerErrorCard failure={failure} onRetry={refetch} retrying={plan.isFetching} />
      </View>
    );
  } else if (trip && view) {
    content = panelFor(trip, view);
  } else {
    content = (
      <Panel>
        <View style={styles.loading}>
          <ActivityIndicator color={colors.textSecondary} />
          <AppText color={colors.textSecondary}>Finding stations…</AppText>
        </View>
      </Panel>
    );
  }

  return (
    <View style={styles.screen} pointerEvents="box-none">
      <View style={styles.top} pointerEvents="box-none">
        <TripTopBar request={request} onBack={() => router.back()} />
        {stale && snapshotAge ? (
          <View style={styles.banner} pointerEvents="box-none">
            <Banner
              tone={BannerTone.Warning}
              icon={IconName.Clock}
              title="Data may be outdated"
              body={`Station counts last updated ${formatAge(snapshotAge.ageSeconds)}`}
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  top: {
    gap: layout.controlGap,
  },
  banner: {
    paddingHorizontal: layout.screenMargin,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  loading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    paddingVertical: 18,
  },
});
