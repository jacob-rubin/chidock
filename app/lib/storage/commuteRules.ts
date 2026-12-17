import { haversineMeters } from '@chidock/shared/mobile';
import type { Commute, NewCommute, SavedPlace } from './types';

export const MAX_COMMUTES = 10;
export const MAX_NAME_LENGTH = 40;

// Two saved ends with the same label this close together are one saved place.
const SAME_PLACE_METERS = 50;

export enum CommuteNameError {
  Empty = 'empty',
  TooLong = 'too_long',
}

export enum CommuteIcon {
  Home = 'home',
  Work = 'work',
  Place = 'place',
}

export interface EndLabels {
  origin: string;
  destination: string;
}

export function validateName(name: string): CommuteNameError | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return CommuteNameError.Empty;
  }
  return trimmed.length > MAX_NAME_LENGTH ? CommuteNameError.TooLong : null;
}

/** "Home → Work" (or "Home -> Work") names its two ends. */
export function labelsFromName(name: string): EndLabels | null {
  const arrow = name.includes('→') ? '→' : '->';
  const at = name.indexOf(arrow);
  if (at < 0) {
    return null;
  }
  const origin = name.slice(0, at).trim();
  const destination = name.slice(at + arrow.length).trim();
  return origin && destination ? { origin, destination } : null;
}

export function endLabels(input: NewCommute): EndLabels {
  return (
    labelsFromName(input.name) ?? {
      origin: input.origin.placeName ?? 'Start',
      destination: input.destination.placeName,
    }
  );
}

export function commuteIcon(label: string): CommuteIcon {
  const key = label.trim().toLowerCase();
  if (key === 'home') {
    return CommuteIcon.Home;
  }
  return key === 'work' ? CommuteIcon.Work : CommuteIcon.Place;
}

export function commuteSubtitle({ origin, destination }: Pick<Commute, 'origin' | 'destination'>) {
  return `${origin.detail ?? origin.label} to ${destination.detail ?? destination.label}`;
}

/** Saved places are the distinct ends of saved commutes, in creation order. */
export function savedPlaces(commutes: readonly Commute[]): SavedPlace[] {
  const places: SavedPlace[] = [];
  for (const place of commutes.flatMap((commute) => [commute.origin, commute.destination])) {
    const label = place.label.toLowerCase();
    const seen = places.some(
      (earlier) =>
        earlier.label.toLowerCase() === label &&
        haversineMeters(earlier, place) <= SAME_PLACE_METERS,
    );
    if (!seen) {
      places.push(place);
    }
  }
  return places;
}
