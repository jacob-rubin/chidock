import * as Location from 'expo-location';

function coords({ lat, lng }: { lat: number; lng: number }): Location.LocationObject {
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
    timestamp: 0,
  };
}

export function grantLocation(at: { lat: number; lng: number }) {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(coords(at));
}

export function denyLocation() {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ status: 'denied' } as Location.LocationPermissionResponse);
}
