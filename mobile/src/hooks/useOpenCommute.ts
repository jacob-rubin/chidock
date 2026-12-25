import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { api } from '@/services/api/client';
import { useJourney } from '@/stores/journeyStore';
import type { Commute } from '@/types/commuteTypes';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';
import { placeIdsOf, restorePlace } from '@/utils/commutes/savedPlaces';

/** Null when Apple no longer has one of the commute's places. */
async function restoreRequest({
  id,
  origin,
  destination,
}: Commute): Promise<JourneyRequest | null> {
  const ids = placeIdsOf([origin, destination]);
  const found = ids.length > 0 ? await api.lookupPlaces(ids) : [];
  const from = restorePlace(origin, found);
  const to = restorePlace(destination, found);
  return from && to
    ? { origin: { kind: OriginKind.Commute, ...from }, destination: to, commuteId: id }
    : null;
}

/** Looks a commute's places up again and opens its results. */
export function useOpenCommute() {
  const { mutate, isPending, variables } = useMutation({ mutationFn: restoreRequest });

  // Callbacks passed to mutate are dropped if the rider leaves Home before the answer.
  const open = (commute: Commute) =>
    mutate(commute, {
      onSuccess: (request) => {
        if (!request) {
          Alert.alert(
            `${commute.name} needs saving again`,
            'Apple Maps no longer finds one of its places. Delete it in Settings, then add it again.',
          );
          return;
        }
        useJourney.getState().setRequest(request);
        router.push('/results');
      },
      onError: () =>
        Alert.alert(`Couldn't open ${commute.name}`, 'Check your connection and try again.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Try again', onPress: () => open(commute) },
        ]),
    });

  return { open, opening: isPending ? variables : null };
}
