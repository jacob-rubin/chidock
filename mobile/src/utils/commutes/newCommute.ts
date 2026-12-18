import type { NewCommute } from '@/types/commuteTypes';
import { OriginKind, type JourneyEndpoint } from '@/types/journeyTypes';

function namedPlace({ label, detail, lat, lng }: JourneyEndpoint) {
  return { placeName: label, detail, lat, lng };
}

export function newCommute(
  name: string,
  origin: JourneyEndpoint & { kind?: OriginKind },
  destination: JourneyEndpoint,
): NewCommute {
  const start = namedPlace(origin);
  return {
    name,
    origin: origin.kind === OriginKind.CurrentLocation ? { ...start, placeName: null } : start,
    destination: namedPlace(destination),
  };
}
