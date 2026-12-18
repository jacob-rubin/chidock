import { MAX_COMMUTE_NAME_LENGTH } from '@/constants/commuteLimits';
import type { Commute, NewCommute } from '@/types/commuteTypes';

export enum CommuteNameError {
  Empty = 'empty',
  TooLong = 'too_long',
}

export enum CommuteIcon {
  Home = 'home',
  Work = 'work',
  Place = 'place',
}

interface EndLabels {
  origin: string;
  destination: string;
}

export function validateName(name: string): CommuteNameError | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return CommuteNameError.Empty;
  }
  return trimmed.length > MAX_COMMUTE_NAME_LENGTH ? CommuteNameError.TooLong : null;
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
