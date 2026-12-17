import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { OriginKind, type JourneyRequest } from '@/lib/journey/journey';
import { validateName } from '@/lib/storage/commuteRules';
import { addCommute, CommuteStoreError } from '@/lib/storage/commutesStore';
import { colors } from '@/lib/theme/colors';
import { TextVariant, textStyles } from '@/lib/theme/type';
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
    <View style={styles.form}>
      <View style={styles.titleRow}>
        <Icon name={IconName.Star} size={18} color={colors.accentText} />
        <AppText variant={TextVariant.Headline} accessibilityRole="header">
          Save this trip as a commute
        </AppText>
      </View>
      <View style={styles.field}>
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
          style={styles.input}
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
      <View style={styles.actions}>
        <Button label="Save commute" disabled={!valid} onPress={save} />
        <Button kind={ButtonKind.Text} label="Not now" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: 16,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  field: {
    gap: 8,
  },
  input: {
    ...textStyles[TextVariant.Body],
    backgroundColor: colors.fillControl,
    borderRadius: 14,
    color: colors.textPrimary,
    fontSize: 17,
    height: 48,
    paddingHorizontal: 14,
  },
  actions: {
    gap: 4,
    marginTop: 4,
  },
});
