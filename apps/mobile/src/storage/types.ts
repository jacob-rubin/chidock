export interface SavedPlace {
  label: string;
  detail: string | null;
  lat: number;
  lng: number;
}

export interface Commute {
  id: string;
  name: string;
  origin: SavedPlace;
  destination: SavedPlace;
  /** ISO time. */
  createdAt: string;
}

export interface NewCommute {
  name: string;
  /** placeName is null when the start was the current location. */
  origin: { placeName: string | null; detail: string | null; lat: number; lng: number };
  destination: { placeName: string; detail: string | null; lat: number; lng: number };
}
