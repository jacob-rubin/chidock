import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { OriginKind, type JourneyRequest } from '@/lib/journey/journey';
import { validateName } from '@/lib/storage/commuteRules';
import { addCommute, CommuteStoreError } from '@/lib/storage/commutesStore';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { Icon, IconName } from '@/components/ui/Icon';

export interface SaveCommuteFormProps {
  request: JourneyRequest;
  onSaved: (commuteId: string) => void;
  onCancel: () => void;
}

/** Names a planned trip and saves it as a commute; the route star and trip arrival use it. */
export function SaveCommuteForm({ request, onSaved, onCancel }: SaveCommuteFormProps) {
  const [name, setName] = useState('');
  const [limitReached, setLimitReached] = useState(false);
  const valid = validateName(name) === null;

  const save = () => {
    const { origin, destination } = request;
    const result = addCommute({
      name,
      origin: {
        placeName: origin.kind === OriginKind.CurrentLocation ? null : origin.label,
        detail: origin.detail,
        lat: origin.lat,
        lng: origin.lng,
      },
      destination: {
        placeName: destination.label,
        detail: destination.detail,
        lat: destination.lat,
        lng: destination.lng,
      },
    });
    if (result.ok) {
      onSaved(result.commute.id);
    } else if (result.error === CommuteStoreError.Limit) {
      setLimitReached(true);
    }
  };

  return (
    <View className="gap-[16px]">
      <View className="flex-row items-center gap-[8px]">
        <Icon name={IconName.Star} size={18} color={colors.accentText} />
        <AppText variant={TextVariant.Headline} accessibilityRole="header">
          Save this trip as a commute
        </AppText>
      </View>
      <View className="gap-[8px]">
        <AppText variant={TextVariant.Overline} color={colors.textSecondary}>
          Name
        </AppText>
        <TextInput
          accessibilityLabel="Commute name"
          autoCapitalize="words"
          autoCorrect={false}
          keyboardAppearance="dark"
          placeholder="Home → Work"
          placeholderTextColor={colors.textTertiary}
          returnKeyType="done"
          selectionColor={colors.accent}
          value={name}
          onChangeText={setName}
          onSubmitEditing={() => valid && save()}
          className="h-[48px] rounded-[14px] bg-fillControl px-[14px] font-normal text-[17px] text-textPrimary"
        />
        <AppText variant={TextVariant.Caption}>
          Saves your start and destination. Stations are picked fresh from live data each time you
          tap it.
        </AppText>
        {limitReached ? (
          <AppText variant={TextVariant.Caption} color={colors.danger}>
            You can save up to 10 commutes.
          </AppText>
        ) : null}
      </View>
      <View className="mt-[4px] gap-[4px]">
        <Button label="Save commute" disabled={!valid} onPress={save} />
        <Button kind={ButtonKind.Text} label="Not now" onPress={onCancel} />
      </View>
    </View>
  );
}
