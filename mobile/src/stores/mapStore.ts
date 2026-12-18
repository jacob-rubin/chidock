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
