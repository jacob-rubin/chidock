import type { LatLng } from '@chidock/shared/mobile';
import type { TripLeg } from '@/lib/api/types';
import { OriginKind, type JourneyRequest } from '@/lib/journey/journey';
import { CommuteIcon, commuteIcon } from '@/lib/storage/commuteRules';
import { commuteIconStyles } from '@/components/commute/iconStyles';
import { IconName } from '@/components/ui/Icon';
import { MarkerKind, type SceneMarker } from '@/components/map/scene';

const destinationIcons: Record<CommuteIcon, IconName | undefined> = {
  [CommuteIcon.Home]: IconName.Home,
  [CommuteIcon.Work]: IconName.Work,
  [CommuteIcon.Place]: undefined,
};

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

export function polylinePoints(leg: TripLeg): LatLng[] {
  return leg.polyline.map(([lat, lng]) => ({ lat, lng }));
}

export function destinationMarker({ destination }: JourneyRequest): SceneMarker {
  const icon = destinationIcons[commuteIcon(destination.label)];
  return {
    kind: MarkerKind.Destination,
    id: 'destination',
    at: point(destination),
    ...(icon ? { icon } : {}),
  };
}

/** Where a commute or typed-in start begins; none when the trip starts at the rider. */
export function originMarker({ origin }: JourneyRequest, label?: string): SceneMarker | null {
  if (origin.kind === OriginKind.CurrentLocation) {
    return null;
  }
  return {
    kind: MarkerKind.CommuteOrigin,
    id: 'origin',
    at: point(origin),
    icon: commuteIconStyles[commuteIcon(origin.label)].icon,
    ...(label ? { label } : {}),
  };
}
