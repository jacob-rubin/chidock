import { create } from 'zustand';
import type { MapScene } from '@/types/mapTypes';

interface MapSceneState extends MapScene {
  owner: symbol | null;
  publish: (owner: symbol, scene: MapScene) => void;
  resetScene: (owner: symbol) => void;
}

export const EMPTY_SCENE: MapScene = { markers: [], routes: [], camera: null, dimmed: false };

/** What the shared map under the (map) screens shows; each screen describes its own scene. */
export const useMapScene = create<MapSceneState>()((set) => ({
  ...EMPTY_SCENE,
  owner: null,
  publish: (owner, scene) => set({ ...scene, owner }),
  resetScene: (owner) =>
    set((state) => (state.owner === owner ? { ...EMPTY_SCENE, owner: null } : state)),
}));

interface MapOverlayState {
  height: number;
  setHeight: (height: number) => void;
}

/** How far the current screen's bottom overlay reaches above the safe area. */
export const useMapOverlay = create<MapOverlayState>()((set) => ({
  height: 0,
  setHeight: (height) => set({ height }),
}));
