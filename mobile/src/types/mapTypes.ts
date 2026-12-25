import type { LatLng } from '@chidock/shared/mobile';
import type { EdgePadding } from 'react-native-maps';

export enum MarkerKind {
  NearbyStation = 'nearby_station',
  Pickup = 'pickup',
  Dropoff = 'dropoff',
  Destination = 'destination',
  CommuteOrigin = 'commute_origin',
  SearchResult = 'search_result',
}

export enum MarkerTone {
  Normal = 'normal',
  Muted = 'muted',
  Low = 'low',
  Empty = 'empty',
}

/** The side of its pin a station's count pill opens to. */
export enum PillSide {
  Left = 'left',
  Right = 'right',
}

export enum RouteStyle {
  Walk = 'walk',
  Ride = 'ride',
}

export enum RouteState {
  Active = 'active',
  Upcoming = 'upcoming',
  Completed = 'completed',
}

export enum CameraKind {
  Center = 'center',
  Fit = 'fit',
}

export interface BikePill {
  /** All bikes, including e-bikes. */
  count: number;
  ebikes: number;
  side: PillSide;
}

export interface DockPill {
  count: number;
  side: PillSide;
}

export type SceneMarker = { id: string; at: LatLng } & (
  | { kind: MarkerKind.NearbyStation; count: number; ebikes: number; tone: MarkerTone }
  | { kind: MarkerKind.Pickup; pill?: BikePill }
  | { kind: MarkerKind.Dropoff; pill?: DockPill }
  | { kind: MarkerKind.Destination }
  /** The label is text in a glass pill beside the marker. */
  | { kind: MarkerKind.CommuteOrigin; label?: string }
  /** The number matches the place's row in the list. */
  | { kind: MarkerKind.SearchResult; number: number }
);

export interface SceneRoute {
  id: string;
  style: RouteStyle;
  state: RouteState;
  points: LatLng[];
  /** Leg time pill drawn at the middle of the line. */
  label?: string;
}

export type SceneCamera =
  | { kind: CameraKind.Center; at: LatLng; spanMeters: number }
  | { kind: CameraKind.Fit; points: LatLng[]; padding: EdgePadding };

export interface MapScene {
  markers: SceneMarker[];
  routes: SceneRoute[];
  camera: SceneCamera | null;
  dimmed: boolean;
}
