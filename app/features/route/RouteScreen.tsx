import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { LegKind } from '@/lib/api/types';
import { formatDistance, minutes } from '@/lib/format';
import { appleMapsDirectionsUrl, openAppleMaps, TravelMode } from '@/lib/handoff/appleMaps';
import { OriginKind, useJourney } from '@/lib/journey/journey';
import { LocationPermission, useLocationPermission } from '@/lib/location/permission';
import { TripTopBar } from '@/features/results/TripTopBar';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';
import { LegList } from './LegList';
import { legRows, type LegRow } from './legs';
import { useRouteScene } from './scene';
import { useSelectedTrip, type SelectedTrip } from '@/lib/journey/selectedTrip';
import { StarButton } from './StarButton';

const travelModes: Record<LegKind, TravelMode> = {
  [LegKind.Walk]: TravelMode.Walking,
  [LegKind.Ride]: TravelMode.Cycling,
};

export function RouteScreen() {
  const selected = useSelectedTrip((state) => state.selected);
  if (!selected) {
    return <Redirect href="/" />;
  }
  return <Route selected={selected} />;
}

function Route({ selected }: { selected: SelectedTrip }) {
  const { request, trip, plannedAt } = selected;
  const permission = useLocationPermission().status;
  // Saving from the star sets the journey's commuteId.
  const commuteId = useJourney((state) => state.request?.commuteId ?? null);
  useRouteScene(trip, request);

  const { rows, arrival } = legRows(trip, request, plannedAt);
  const locationOff =
    permission === LocationPermission.Denied || permission === LocationPermission.Undetermined;

  // Without location, Apple Maps carries each leg instead of trip mode.
  const openLeg = ({ leg }: LegRow) => {
    const fromRider = leg === trip.legs[0] && request.origin.kind === OriginKind.CurrentLocation;
    void openAppleMaps(
      appleMapsDirectionsUrl({
        source: fromRider ? undefined : leg.from,
        destination: leg.to,
        mode: travelModes[leg.kind as LegKind],
      }),
    );
  };

  return (
    <View style={styles.screen} pointerEvents="box-none">
      <TripTopBar request={request} onBack={() => router.back()} />
      <Panel>
        <View style={styles.header}>
          <AppText style={styles.total}>{`${minutes(trip.totals.durationSeconds)} min`}</AppText>
          <AppText variant={TextVariant.Secondary} style={styles.arrival}>
            {`arrive ${arrival}`}
          </AppText>
          <AppText variant={TextVariant.Secondary}>
            {formatDistance(trip.totals.distanceMeters)}
          </AppText>
        </View>
        <LegList rows={rows} onOpen={locationOff ? openLeg : undefined} />
        <View style={styles.actions}>
          <View style={styles.primary}>
            {locationOff ? (
              <AppText variant={TextVariant.Secondary} style={styles.notice}>
                Trip mode can&apos;t follow you without location.
              </AppText>
            ) : (
              <Button
                label="Start trip"
                icon={IconName.Locate}
                onPress={() => router.push('/trip')}
              />
            )}
          </View>
          <StarButton
            saved={(commuteId ?? request.commuteId) !== null}
            onPress={() => router.push('/save-commute')}
          />
        </View>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 6,
    paddingTop: 8,
  },
  total: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  arrival: {
    flex: 1,
  },
  actions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  primary: {
    flex: 1,
    justifyContent: 'center',
  },
  notice: {
    paddingLeft: 6,
  },
});
