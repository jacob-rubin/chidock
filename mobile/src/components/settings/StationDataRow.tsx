import { LabeledContent, Text } from '@expo/ui/swift-ui';
import { LOOP } from '@/constants';
import { useNearbyStations } from '@/hooks/queries/useNearbyStations';
import { useChicagoLocation } from '@/stores/locationStore';
import { formatAge } from '@/utils/format';

export function StationDataRow() {
  const { position } = useChicagoLocation();
  const { data } = useNearbyStations(position ?? LOOP);

  return (
    <LabeledContent label="Refreshed every minute">
      <Text>{data ? formatAge(data.snapshot.ageSeconds) : '—'}</Text>
    </LabeledContent>
  );
}
