import type { LatLng } from '@chidock/shared/mobile';
import type { EdgePadding } from 'react-native-maps';
import type { CommuteIcon } from '@/types/commuteTypes';

export enum MarkerKind {
  NearbyStation = 'nearby_station',
  Pickup = 'pickup',
  Dropoff = 'dropoff',
  Destination = 'destination',
  CommuteOrigin = 'commute_origin',
}

export enum MarkerTone {
  Normal = 'normal',
  Muted = 'muted',
  Low = 'low',
  Empty = 'empty',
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

export interface SceneMarker {
  kind: MarkerKind;
  id: string;
  at: LatLng;
  /** Bikes or docks shown on station markers. */
  count?: number;
  /** E-bike subset of count for pickup and nearby station markers. */
  ebikes?: number;
  tone?: MarkerTone;
  icon?: CommuteIcon;
  /** Commute origins only: text in a glass pill beside the marker. */
  label?: string;
}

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
