import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useJourney } from '@/lib/journey/journey';
import { SheetBackground } from '@/features/settings/SheetBackground';
import { layout } from '@/lib/theme/layout';
import { SaveCommuteForm } from './SaveCommuteForm';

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
    useJourney.getState().setRequest({ ...request, commuteId });
    router.back();
  };

  return (
    <SheetBackground>
      <View style={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
        <SaveCommuteForm request={request} onSaved={saved} onCancel={() => router.back()} />
      </View>
    </SheetBackground>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenMargin,
    paddingTop: 28,
  },
});
