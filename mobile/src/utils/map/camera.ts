import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import type { LatLng as MapLatLng, Region } from 'react-native-maps';

const METERS_PER_DEGREE_LAT = 111_320;

export function toMapLatLng({ lat, lng }: LatLng): MapLatLng {
  return { latitude: lat, longitude: lng };
}

export function regionFor(at: LatLng, spanMeters: number): Region {
  return {
    latitude: at.lat,
    longitude: at.lng,
    latitudeDelta: spanMeters / METERS_PER_DEGREE_LAT,
    longitudeDelta: spanMeters / (METERS_PER_DEGREE_LAT * Math.cos((at.lat * Math.PI) / 180)),
  };
}

/** The point halfway along a line by distance, where leg time pills sit. */
export function midpoint(points: readonly LatLng[]): LatLng | null {
  const first = points[0];
  if (!first) {
    return null;
  }
  const lengths = points.slice(1).map((point, index) => haversineMeters(points[index]!, point));
  let remaining = lengths.reduce((sum, length) => sum + length, 0) / 2;
  for (const [index, length] of lengths.entries()) {
    const start = points[index]!;
    const end = points[index + 1]!;
    if (remaining <= length && length > 0) {
      const t = remaining / length;
      return {
        lat: start.lat + (end.lat - start.lat) * t,
        lng: start.lng + (end.lng - start.lng) * t,
      };
    }
    remaining -= length;
  }
  return first;
}
