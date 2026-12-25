import type { LatLng } from '@chidock/shared/mobile';
import type { EdgePadding } from 'react-native-maps';
import { DEFAULT_SPAN_METERS, LOOP } from '@/constants';
import { layout } from '@/theme/layout';
import { CameraKind, MarkerKind, type SceneCamera, type SceneMarker } from '@/types/mapTypes';

export interface SearchSceneInput {
  /** In the order they are listed. */
  places: readonly LatLng[];
  origin: LatLng | null;
  destination: LatLng | null;
  position: LatLng | null;
}

const SIDE_PADDING = 40;

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

export function searchMarkers({ places, origin, destination }: SearchSceneInput): SceneMarker[] {
  const markers: SceneMarker[] = places.map((place, index) => ({
    kind: MarkerKind.SearchResult,
    id: `place-${index}`,
    at: point(place),
    number: index + 1,
  }));
  if (origin) markers.push({ kind: MarkerKind.CommuteOrigin, id: 'origin', at: point(origin) });
  if (destination) {
    markers.push({ kind: MarkerKind.Destination, id: 'destination', at: point(destination) });
  }
  return markers;
}

/** Shows the listed places, or else what the rider has chosen, or else where they are. */
export function searchCamera(
  { places, origin, destination, position }: SearchSceneInput,
  topPadding: number,
): SceneCamera {
  const chosen = [origin, destination].filter((at) => at !== null);
  const shown = places.length > 0 ? places : chosen;
  const [first] = shown;
  // Fitting a single point would zoom in as far as the map goes.
  if (!first || shown.length === 1) {
    const at = point(first ?? position ?? LOOP);
    return { kind: CameraKind.Center, at, spanMeters: DEFAULT_SPAN_METERS };
  }
  const padding: EdgePadding = {
    top: topPadding,
    right: SIDE_PADDING,
    bottom: layout.fitGapAbovePanel,
    left: SIDE_PADDING,
  };
  return { kind: CameraKind.Fit, points: shown.map(point), padding };
}
