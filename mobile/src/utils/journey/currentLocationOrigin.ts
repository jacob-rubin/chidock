import type { LatLng } from '@chidock/shared/mobile';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';

export function currentLocationOrigin({ lat, lng }: LatLng): JourneyRequest['origin'] {
  return { kind: OriginKind.CurrentLocation, label: 'My location', detail: null, lat, lng };
}
