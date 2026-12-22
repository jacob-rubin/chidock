import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useJourney } from '@/stores/journeyStore';
import { SaveCommuteForm } from '@/components/commute/SaveCommuteForm';
import { GlassSheet } from '@/components/ui/GlassSurface';

/** The sheet the route star opens. Saving marks the journey as a commute so the star fills. */
export function SaveCommuteSheet() {
  const insets = useSafeAreaInsets();
  const request = useJourney((state) => state.request);

  useEffect(() => {
    if (!request) {
      router.back();
    }
  }, [request]);

  if (!request) {
    return null;
  }

  const saved = (commuteId: string) => {
    useJourney.getState().associateCommute(commuteId);
    router.back();
  };

  return (
    <GlassSheet>
      <View className="px-[16px] pt-[28px]" style={{ paddingBottom: insets.bottom + 16 }}>
        <SaveCommuteForm request={request} onSaved={saved} onCancel={() => router.back()} />
      </View>
    </GlassSheet>
  );
}
