import MapView, { Marker } from 'react-native-maps';
import type { SavedPlace } from '@/types/savedPlace';
import { toMapLatLng } from '@/utils/map/camera';

export function PlacePreview({ places }: { places: readonly SavedPlace[] }) {
  if (!places.length) return null;
  const latitudes = places.map((place) => place.lat);
  const longitudes = places.map((place) => place.lng);
  const north = Math.max(...latitudes);
  const south = Math.min(...latitudes);
  const east = Math.max(...longitudes);
  const west = Math.min(...longitudes);

  return (
    <MapView
      style={{ height: 156 }}
      userInterfaceStyle="dark"
      scrollEnabled={false}
      zoomEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
      showsPointsOfInterests={false}
      region={{
        latitude: (north + south) / 2,
        longitude: (east + west) / 2,
        latitudeDelta: Math.max(0.008, (north - south) * 2.5),
        longitudeDelta: Math.max(0.008, (east - west) * 1.4),
      }}
    >
      {places.map((place, index) => (
        <Marker key={index} coordinate={toMapLatLng(place)} title={place.label} />
      ))}
    </MapView>
  );
}
