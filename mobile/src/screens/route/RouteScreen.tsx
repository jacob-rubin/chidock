import { Redirect, router } from 'expo-router';
import { View } from 'react-native';
import { LegKind } from '@/services/api/types';
import { formatDistance, minutes } from '@/utils/format';
import { openAppleMaps, TravelMode } from '@/services/appleMapsService';
import { OriginKind, type JourneyRequest, type SelectedTrip } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { LocationPermission } from '@/types/locationPermission';
import { useLocationPermission } from '@/stores/locationStore';
import { useDistanceUnit } from '@/stores/settingsStore';
import { TripTopBar } from '@/components/trip/TripTopBar';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';
import { LegList } from '@/components/route/LegList';
import { legRows, type LegRow } from '@/utils/route/legRows';
import { useRouteScene } from '@/hooks/map/useRouteScene';
import { useSavedPlaceToggle } from '@/hooks/useSavedPlaceToggle';
import { StarButton } from '@/components/savedPlaces/StarButton';

const travelModes: Record<LegKind, TravelMode> = {
  [LegKind.Walk]: TravelMode.Walking,
  [LegKind.Ride]: TravelMode.Cycling,
};

export function RouteScreen() {
  const request = useJourney((state) => state.request);
  const selectedTrip = useJourney((state) => state.selectedTrip);
  if (!request || !selectedTrip) {
    return <Redirect href="/" />;
  }
  return <Route request={request} selected={selectedTrip} />;
}

function Route({ request, selected }: { request: JourneyRequest; selected: SelectedTrip }) {
  const { trip, plannedAt } = selected;
  const permission = useLocationPermission();
  const distanceUnit = useDistanceUnit();
  const { saved, destinationLabel, toggle } = useSavedPlaceToggle(request.destination);
  useRouteScene(trip, request);

  const displayRequest: JourneyRequest = {
    ...request,
    destination: { ...request.destination, label: destinationLabel },
  };
  const { rows, arrival } = legRows(trip, displayRequest, plannedAt, distanceUnit);
  const locationOff =
    permission === LocationPermission.Denied || permission === LocationPermission.Undetermined;

  // Without location, Apple Maps carries each leg instead of trip mode.
  const openLeg = ({ leg }: LegRow) => {
    const fromRider = leg === trip.legs[0] && request.origin.kind === OriginKind.CurrentLocation;
    void openAppleMaps({
      source: fromRider ? undefined : leg.from,
      destination: leg.to,
      mode: travelModes[leg.kind as LegKind],
    });
  };

  return (
    <View className="flex-1" pointerEvents="box-none">
      <TripTopBar request={request} onBack={() => router.back()} />
      <Panel>
        <View className="flex-row items-baseline gap-[10px] px-[6px] pt-[8px]">
          <AppText className="!text-[30px] font-bold tracking-[-0.5px]">{`${minutes(trip.totals.durationSeconds)} min`}</AppText>
          <AppText variant={TextVariant.Secondary} className="flex-1">
            {`arrive ${arrival}`}
          </AppText>
          <AppText variant={TextVariant.Secondary}>
            {formatDistance(trip.totals.distanceMeters, distanceUnit)}
          </AppText>
        </View>
        <LegList rows={rows} onOpen={locationOff ? openLeg : undefined} />
        <View className="mt-[4px] flex-row items-center gap-[10px]">
          <View className="flex-1 justify-center">
            {locationOff ? (
              <AppText variant={TextVariant.Secondary} className="pl-[6px]">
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
          <StarButton saved={saved} onPress={toggle} />
        </View>
      </Panel>
    </View>
  );
}
