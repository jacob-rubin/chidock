import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { SavedPlaceNameError } from '@/types/savedPlaceTypes';
import { savedPlaceSubtitle, validateSavedPlaceName } from '@/utils/savedPlaces/savedPlaceName';
import { useSavedPlace, useSavedPlacesStore } from '@/stores/savedPlacesStore';
import { useHydrated } from '@/hooks/useHydrated';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { GlassSheet } from '@/components/ui/GlassSurface';
import { TextField } from '@/components/ui/TextField';

const nameErrorCopy: Record<SavedPlaceNameError, string> = {
  [SavedPlaceNameError.Empty]: 'Enter a name',
  [SavedPlaceNameError.TooLong]: 'Use 40 characters or fewer',
};

export function SavedPlaceEditScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const savedPlace = useSavedPlace(id);
  const hydrated = useHydrated(useSavedPlacesStore);
  // Null until the rider types, so the field shows the name once storage has loaded.
  const [edited, setEdited] = useState<string | null>(null);

  // Covers an unknown ID and a saved place that was just deleted.
  useEffect(() => {
    if (hydrated && !savedPlace) {
      router.back();
    }
  }, [hydrated, savedPlace]);

  if (!savedPlace) {
    return null;
  }

  const draft = edited ?? savedPlace.name;
  const error = validateSavedPlaceName(draft);
  const unchanged = draft.trim() === savedPlace.name;

  const save = () => {
    if (useSavedPlacesStore.getState().renameSavedPlace(savedPlace.id, draft).ok) {
      router.back();
    }
  };

  const confirmDelete = () =>
    Alert.alert(`Delete ${savedPlace.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => useSavedPlacesStore.getState().deleteSavedPlace(savedPlace.id),
      },
    ]);

  return (
    <GlassSheet>
      <View className="gap-[16px] px-[16px] pt-[28px]">
        <AppText variant={TextVariant.SheetTitle} accessibilityRole="header">
          Edit saved place
        </AppText>
        <View className="gap-[8px]">
          <AppText variant={TextVariant.Overline} color={colors.textSecondary}>
            Name
          </AppText>
          <View className="rounded-[16px] bg-fillControl px-[16px]">
            <TextField
              accessibilityLabel="Saved place name"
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
        <AppText variant={TextVariant.Secondary}>{savedPlaceSubtitle(savedPlace)}</AppText>
        <Button label="Save" disabled={error !== null || unchanged} onPress={save} />
        <Button kind={ButtonKind.Destructive} label="Delete saved place" onPress={confirmDelete} />
      </View>
    </GlassSheet>
  );
}
