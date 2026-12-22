import { Redirect } from 'expo-router';
import { KeyboardAvoidingView, View } from 'react-native';
import { useJourney } from '@/stores/journeyStore';
import { useDistanceUnit } from '@/stores/settingsStore';
import { useActiveTrip } from '@/stores/tripStore';
import { TripEventType, TripPhase, type ActiveTrip } from '@/types/trip/tripTypes';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { formatClock, formatDistance, formatMinutes } from '@/utils/format';
import { dispatchTrip } from '@/hooks/useTripController';
import { useArrivalScene } from '@/hooks/map/useTripScene';
import { SaveCommuteForm } from '@/components/commute/SaveCommuteForm';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon, IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';

export function ArrivalScreen() {
  const trip = useActiveTrip();
  if (!trip || trip.phase !== TripPhase.Arrived || trip.arrivedAt === null) {
    return <Redirect href="/" />;
  }
  return <Arrival trip={trip} arrivedAt={trip.arrivedAt} />;
}

function end() {
  dispatchTrip({ type: TripEventType.Ended });
}

function Arrival({ trip, arrivedAt }: { trip: ActiveTrip; arrivedAt: number }) {
  useArrivalScene(trip);
  const distanceUnit = useDistanceUnit();

  const elapsed = formatMinutes((arrivedAt - trip.startedAt) / 1000);
  const distance = formatDistance(
    trip.legs.reduce((sum, leg) => sum + leg.distanceMeters, 0),
    distanceUnit,
  );

  const saved = (commuteId: string) => {
    useJourney.getState().associateCommute(commuteId);
    end();
  };

  return (
    <KeyboardAvoidingView
      behavior="position"
      className="flex-1"
      contentContainerStyle={{ flex: 1 }}
      pointerEvents="box-none"
    >
      <View className="flex-1" pointerEvents="box-none">
        <Panel>
          <View className="flex-row items-center gap-[14px] px-[6px] pt-[8px]">
            <View className="h-[52px] w-[52px] items-center justify-center rounded-full bg-accent">
              <Icon name={IconName.Check} size={26} color={colors.white} />
            </View>
            <View className="flex-1 gap-[2px]">
              <AppText variant={TextVariant.SheetTitle} accessibilityRole="header">
                You&apos;ve arrived
              </AppText>
              <AppText variant={TextVariant.Secondary}>
                {`${elapsed} · ${distance} · arrived ${formatClock(new Date(arrivedAt))}`}
              </AppText>
            </View>
          </View>
          {trip.request.commuteId === null ? (
            <Card>
              <SaveCommuteForm request={trip.request} onSaved={saved} onCancel={end} />
            </Card>
          ) : (
            <Button label="Done" onPress={end} />
          )}
        </Panel>
      </View>
    </KeyboardAvoidingView>
  );
}
