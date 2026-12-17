import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';
import { SheetBackground } from '@/features/settings/SheetBackground';
import { CommuteNameError, validateName } from '@/lib/storage/commuteRules';
import {
  deleteCommute,
  renameCommute,
  useCommute,
  useCommutesStore,
} from '@/lib/storage/commutesStore';
import { useHydrated } from '@/lib/storage/useHydrated';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { GlassSurface } from '@/components/ui/GlassSurface';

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
    return <SheetBackground />;
  }

  const draft = edited ?? commute.name;
  const error = validateName(draft);
  const unchanged = draft.trim() === commute.name;

  const save = () => {
    if (renameCommute(commute.id, draft).ok) {
      router.back();
    }
  };

  const confirmDelete = () =>
    Alert.alert(`Delete ${commute.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteCommute(commute.id) },
    ]);

  return (
    <SheetBackground>
      <View className="gap-[16px] px-[16px] pt-[28px]">
        <AppText variant={TextVariant.SheetTitle} accessibilityRole="header">
          Edit commute
        </AppText>
        <View className="gap-[8px]">
          <AppText variant={TextVariant.Overline} color={colors.textSecondary}>
            Name
          </AppText>
          <GlassSurface radius={16} style={{ height: 50, justifyContent: 'center' }}>
            <TextInput
              accessibilityLabel="Commute name"
              value={draft}
              onChangeText={setEdited}
              onSubmitEditing={() => !error && !unchanged && save()}
              autoCapitalize="words"
              autoCorrect={false}
              keyboardAppearance="dark"
              returnKeyType="done"
              selectionColor={colors.accent}
              className="h-full px-[16px] text-[16px] font-normal text-textPrimary"
            />
          </GlassSurface>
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete commute"
          onPress={confirmDelete}
          className="min-h-[44px] items-center justify-center active:opacity-70"
        >
          <AppText color={colors.danger} className="font-semibold">
            Delete commute
          </AppText>
        </Pressable>
      </View>
    </SheetBackground>
  );
}
