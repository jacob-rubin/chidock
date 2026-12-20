import type { LatLng } from '@chidock/shared/mobile';
import { Linking } from 'react-native';

const DIRECTIONS_URL = 'https://maps.apple.com/directions';

export enum TravelMode {
  Walking = 'walking',
  Cycling = 'cycling',
}

export interface DirectionsRequest {
  destination: LatLng;
  /** Omitted when the trip starts at the current location. */
  source?: LatLng;
  /** Omitted for Apple Maps' default directions. */
  mode?: TravelMode;
}

function point({ lat, lng }: LatLng): string {
  return encodeURIComponent(`${lat.toFixed(6)},${lng.toFixed(6)}`);
}

/** iOS 18.4+ opens these links in Apple Maps, including cycling directions (TD-23). */
function appleMapsDirectionsUrl({ destination, source, mode }: DirectionsRequest): string {
  const params = [
    source ? `source=${point(source)}` : null,
    `destination=${point(destination)}`,
    mode ? `mode=${mode}` : null,
  ].filter((param) => param !== null);
  return `${DIRECTIONS_URL}?${params.join('&')}`;
}

export async function openAppleMaps(request: DirectionsRequest): Promise<void> {
  await Linking.openURL(appleMapsDirectionsUrl(request));
}
