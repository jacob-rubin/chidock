import type { LatLng } from '@chidock/shared/mobile';
import type { EdgePadding } from 'react-native-maps';
import { create } from 'zustand';
import type { IconName } from '@/components/ui/Icon';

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
  tone?: MarkerTone;
  icon?: IconName;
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

export interface MapSceneState extends MapScene {
  setScene: (scene: Partial<MapScene>) => void;
  resetScene: () => void;
}

export const EMPTY_SCENE: MapScene = { markers: [], routes: [], camera: null, dimmed: false };

/** What the shared map under the (map) screens shows; each screen describes its own scene. */
export const useMapScene = create<MapSceneState>()((set) => ({
  ...EMPTY_SCENE,
  setScene: (scene) => set(scene),
  resetScene: () => set(EMPTY_SCENE),
}));
