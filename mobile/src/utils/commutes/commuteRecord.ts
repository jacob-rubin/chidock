import type { Commute, NewCommute } from '@/types/commuteTypes';
import type { SavedPlace } from '@/types/savedPlace';
import { endLabels, labelsFromName } from './commuteName';

function savedPlace(label: string, { detail, lat, lng }: Omit<SavedPlace, 'label'>): SavedPlace {
  return { label, detail, lat, lng };
}

export function buildCommute(input: NewCommute, id: string, createdAt: Date): Commute {
  const labels = endLabels(input);
  return {
    id,
    name: input.name.trim(),
    origin: savedPlace(labels.origin, input.origin),
    destination: savedPlace(labels.destination, input.destination),
    createdAt: createdAt.toISOString(),
  };
}

/** Only an "A → B" name relabels the ends; a plain name keeps the labels. */
export function renamedCommute(existing: Commute, name: string): Commute {
  const trimmed = name.trim();
  const labels = labelsFromName(trimmed);
  if (!labels) {
    return { ...existing, name: trimmed };
  }
  return {
    ...existing,
    name: trimmed,
    origin: { ...existing.origin, label: labels.origin },
    destination: { ...existing.destination, label: labels.destination },
  };
}
