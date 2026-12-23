import { MAX_COMMUTE_NAME_LENGTH } from '@/constants';
import { CommuteNameError, type Commute } from '@/types/commuteTypes';

export function validateName(name: string): CommuteNameError | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return CommuteNameError.Empty;
  }
  return trimmed.length > MAX_COMMUTE_NAME_LENGTH ? CommuteNameError.TooLong : null;
}

export function commuteSubtitle({ origin, destination }: Pick<Commute, 'origin' | 'destination'>) {
  return `${origin.detail ?? origin.label} to ${destination.detail ?? destination.label}`;
}
