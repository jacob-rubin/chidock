import { PlacePreview } from '@/components/map/PlacePreview';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { CommuteNameError } from '@/types/commuteTypes';
import { validateName } from '@/utils/commutes/commuteName';
import { useCommute, useCommutesStore } from '@/stores/commutesStore';
import { useHydrated } from '@/hooks/useHydrated';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { GlassSheet } from '@/components/ui/GlassSurface';
import { TextField } from '@/components/ui/TextField';

const nameErrorCopy: Record<CommuteNameError, string> = {
  [CommuteNameError.Empty]: 'Enter a name',
  [CommuteNameError.TooLong]: 'Use 40 characters or fewer',
};

export function CommuteEditScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const commute = useCommute(id);
  const hydrated = useHydrated(useCommutesStore);
  // Null until the rider types, so the field shows the name once storage has loaded.
  const [edited, setEdited] = useState<string | null>(null);

  // Covers an unknown ID and a commute that was just deleted.
  useEffect(() => {
    if (hydrated && !commute) {
      router.back();
    }
  }, [hydrated, commute]);

  if (!commute) {
    return null;
  }

  const draft = edited ?? commute.name;
  const error = validateName(draft);
  const unchanged = draft.trim() === commute.name;

  const save = () => {
    if (useCommutesStore.getState().renameCommute(commute.id, draft).ok) {
      router.back();
    }
  };

  const confirmDelete = () =>
    Alert.alert(`Delete ${commute.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => useCommutesStore.getState().deleteCommute(commute.id),
      },
    ]);

  return (
    <GlassSheet>
      <PlacePreview places={[commute.origin, commute.destination]} />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-[16px] px-[16px] py-[28px]"
      >
        <AppText variant={TextVariant.SheetTitle} accessibilityRole="header">
          Edit commute
        </AppText>
        <View className="gap-[8px]">
          <AppText variant={TextVariant.Overline} color={colors.textSecondary}>
            Name
          </AppText>
          <View className="rounded-[16px] bg-fillControl px-[16px]">
            <TextField
              accessibilityLabel="Commute name"
              autoCapitalize="words"
              height={50}
              returnKey="done"
              value={draft}
              onChangeText={setEdited}
              onSubmit={() => !error && !unchanged && save()}
            />
          </View>
          {error ? (
            <AppText variant={TextVariant.Caption} color={colors.danger}>
              {nameErrorCopy[error]}
            </AppText>
          ) : null}
        </View>
        <AppText variant={TextVariant.Secondary}>
          {`${commute.origin.label} to ${commute.destination.label}`}
        </AppText>
        <Button label="Save" disabled={error !== null || unchanged} onPress={save} />
        <Button kind={ButtonKind.Destructive} label="Delete commute" onPress={confirmDelete} />
      </ScrollView>
    </GlassSheet>
  );
}
