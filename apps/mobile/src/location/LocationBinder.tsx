import { useBindLocationPermission } from './permission';
import { useBindCurrentPosition } from './position';

/** Owns the app's one permission refresh and one position watch. Mounted from the root layout. */
export function LocationBinder() {
  useBindLocationPermission();
  useBindCurrentPosition();
  return null;
}
