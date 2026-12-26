import { useState } from 'react';
import { View } from 'react-native';
import { type JourneyRequest } from '@/types/journeyTypes';
import { validateName } from '@/utils/commutes/commuteName';
import { useSaveCommute } from '@/hooks/useSaveCommute';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { Icon, IconName } from '@/components/ui/Icon';
import { TextField } from '@/components/ui/TextField';

const RETYPE_HINT = 'Tap + on the map to add the commute, and type the full address.';

export interface SaveCommuteFormProps {
  request: JourneyRequest;
  onSaved: (commuteId: string) => void;
  onCancel: () => void;
}

/** Names a planned trip and saves it as a commute; the route star and trip arrival use it. */
export function SaveCommuteForm({ request, onSaved, onCancel }: SaveCommuteFormProps) {
  const [name, setName] = useState('');
  const { save, saving, problem } = useSaveCommute({ retypeHint: RETYPE_HINT, onSaved });
  const valid = validateName(name) === null;

  const submit = () => {
    const { origin, destination } = request;
    save({ name, origin, destination });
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
        <View className="rounded-[14px] bg-fillControl px-[14px]">
          <TextField
            accessibilityLabel="Commute name"
            autoCapitalize="words"
            height={48}
            placeholder="Home → Work"
            returnKey="done"
            value={name}
            onChangeText={setName}
            onSubmit={() => valid && !saving && submit()}
          />
        </View>
        <AppText variant={TextVariant.Caption}>
          Saves your start and destination. Stations are picked fresh from live data each time you
          tap it.
        </AppText>
        {problem ? (
          <AppText variant={TextVariant.Caption} color={colors.danger}>
            {problem}
          </AppText>
        ) : null}
      </View>
      <View className="mt-[4px] gap-[4px]">
        <Button label="Save commute" disabled={!valid || saving} onPress={submit} />
        <Button kind={ButtonKind.Text} label="Not now" onPress={onCancel} />
      </View>
    </View>
  );
}
