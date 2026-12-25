import { create } from 'zustand';

interface MapCoverState {
  /** How far each panel reaches up from the bottom of the screen, in points. */
  covers: ReadonlyMap<symbol, number>;
  cover: (owner: symbol, height: number) => void;
  uncover: (owner: symbol) => void;
}

/** What hides the bottom of the map, where Apple's logo and legal link must stay visible. */
export const useMapCover = create<MapCoverState>()((set) => ({
  covers: new Map(),
  cover: (owner, height) => set(({ covers }) => ({ covers: new Map(covers).set(owner, height) })),
  uncover: (owner) =>
    set(({ covers }) => ({ covers: new Map([...covers].filter(([other]) => other !== owner)) })),
}));

export const useCoveredBottom = (): number =>
  useMapCover((state) => Math.max(0, ...state.covers.values()));
