import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import { LOOP } from '@/constants';

const CHICAGO_RADIUS_METERS = 50_000;

export function isOutsideChicago(position: LatLng): boolean {
  return haversineMeters(LOOP, position) > CHICAGO_RADIUS_METERS;
}
