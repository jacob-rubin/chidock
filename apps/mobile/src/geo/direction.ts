import type { LatLng } from '@chidock/shared/mobile';

export enum CompassDirection {
  North = 'north',
  Northeast = 'northeast',
  East = 'east',
  Southeast = 'southeast',
  South = 'south',
  Southwest = 'southwest',
  West = 'west',
  Northwest = 'northwest',
}

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

export function compassDirection(from: LatLng, to: LatLng): CompassDirection {
  const fromLat = toRadians(from.lat);
  const toLat = toRadians(to.lat);
  const dLng = toRadians(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(toLat);
  const x =
    Math.cos(fromLat) * Math.sin(toLat) - Math.sin(fromLat) * Math.cos(toLat) * Math.cos(dLng);
  const bearing = (toDegrees(Math.atan2(y, x)) + 360) % 360;
  const directions = [
    CompassDirection.North,
    CompassDirection.Northeast,
    CompassDirection.East,
    CompassDirection.Southeast,
    CompassDirection.South,
    CompassDirection.Southwest,
    CompassDirection.West,
    CompassDirection.Northwest,
  ] as const;

  return directions[Math.round(bearing / 45) % directions.length] ?? CompassDirection.North;
}
