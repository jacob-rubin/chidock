import type { LatLng } from '@chidock/shared/mobile';
import * as Location from 'expo-location';

export function locationAt({ lat, lng }: LatLng, timestamp = Date.now()): Location.LocationObject {
  return {
    coords: {
      latitude: lat,
      longitude: lng,
      altitude: null,
      accuracy: 10,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp,
  };
}

export function grantLocation(at: LatLng | null) {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(at ? locationAt(at) : null);
}

export function denyLocation() {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ status: 'denied' } as Location.LocationPermissionResponse);
}
