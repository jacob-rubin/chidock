import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { findTypedAddress } from '@/services/api/typedAddress';
import { saveProblem, useCommutesStore } from '@/stores/commutesStore';
import type { NewCommute } from '@/types/commuteTypes';
import { OriginKind } from '@/types/journeyTypes';
import type { PlaceDetails } from '@/types/placeDetails';
import { isSamePlace } from '@/utils/search/recentPlaces';

const CHECK_FAILED = "Couldn't check the address. Check your connection and try again.";

export interface SaveCommuteOptions {
  /** How the rider can enter the address again from this screen. */
  retypeHint: string;
  onSaved: (commuteId: string) => void;
}

function addressesIn({ origin, destination }: NewCommute): PlaceDetails[] {
  const places = origin.kind === OriginKind.CurrentLocation ? [destination] : [origin, destination];
  return places.filter(({ id }) => id === undefined);
}

async function leadBackToThemselves(addresses: readonly PlaceDetails[]): Promise<boolean> {
  const checks = addresses.map(async (address) => {
    const found = address.typed ? await findTypedAddress(address.typed) : null;
    return found !== null && isSamePlace(found, address);
  });
  return (await Promise.all(checks)).every(Boolean);
}

/** Saves a commute after checking that any typed address will find the same place next time. */
export function useSaveCommute({ retypeHint, onSaved }: SaveCommuteOptions) {
  const [problem, setProblem] = useState<string | null>(null);
  const { mutate, isPending } = useMutation({ mutationFn: leadBackToThemselves });

  const add = (commute: NewCommute) => {
    const result = useCommutesStore.getState().addCommute(commute);
    if (result.ok) onSaved(result.commute.id);
    else setProblem(saveProblem(result.error));
  };

  const save = (commute: NewCommute) => {
    setProblem(null);
    const addresses = addressesIn(commute);
    if (addresses.length === 0) {
      add(commute);
      return;
    }
    mutate(addresses, {
      onSuccess: (allFound) =>
        allFound
          ? add(commute)
          : setProblem(`What you typed doesn't lead back to this address. ${retypeHint}`),
      onError: () => setProblem(CHECK_FAILED),
    });
  };

  return { save, saving: isPending, problem, clearProblem: () => setProblem(null) };
}
