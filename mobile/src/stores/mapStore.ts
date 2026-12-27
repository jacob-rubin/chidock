import { create } from 'zustand';
import type { MapScene } from '@/types/mapTypes';

interface MapSceneState extends MapScene {
  owner: symbol | null;
  /** Points from the physical screen bottom to the top of the overlay covering the map. */
  bottomInset: number;
  publish: (owner: symbol, scene: MapScene) => void;
  resetScene: (owner: symbol) => void;
  setBottomInset: (bottomInset: number) => void;
}

export const EMPTY_SCENE: MapScene = { markers: [], routes: [], camera: null, dimmed: false };

/** What the shared map under the (map) screens shows; each screen describes its own scene. */
export const useMapScene = create<MapSceneState>()((set) => ({
  ...EMPTY_SCENE,
  owner: null,
  bottomInset: 0,
  publish: (owner, scene) => set({ ...scene, owner }),
  resetScene: (owner) =>
    set((state) => (state.owner === owner ? { ...EMPTY_SCENE, owner: null } : state)),
  setBottomInset: (bottomInset) => set({ bottomInset }),
}));
