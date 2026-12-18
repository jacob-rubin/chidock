import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useJourney } from '@/stores/journeyStore';
import { SheetBackground } from '@/components/ui/SheetBackground';
import { SaveCommuteForm } from '@/components/commute/SaveCommuteForm';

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
    return <SheetBackground />;
  }

  const saved = (commuteId: string) => {
    useJourney.getState().associateCommute(commuteId);
    router.back();
  };

  return (
    <SheetBackground>
      <View className="px-[16px] pt-[28px]" style={{ paddingBottom: insets.bottom + 16 }}>
        <SaveCommuteForm request={request} onSaved={saved} onCancel={() => router.back()} />
      </View>
    </SheetBackground>
  );
}
