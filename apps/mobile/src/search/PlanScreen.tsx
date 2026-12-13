import { haversineMeters } from '@chidock/shared/mobile';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOOP } from '../geo/constants';
import { OriginKind, useJourney, type JourneyEndpoint } from '../journey/journey';
import { LocationPermission, useLocationPermission } from '../location/permission';
import { useCurrentPosition } from '../location/position';
import { ROW_PADDING, SettingsSection } from '../settings/SettingsSection';
import { SheetBackground } from '../settings/SheetBackground';
import { savedPlaces, validateName } from '../storage/commuteRules';
import { addCommute, CommuteStoreError, useCommutes } from '../storage/commutesStore';
import { colors } from '../theme/colors';
import { layout } from '../theme/layout';
import { TextVariant, textStyles } from '../theme/type';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { EndpointFields, PlanField } from './EndpointFields';
import { LocationOffCard } from './LocationOffCard';
import { MIN_QUERY_LENGTH } from './logic';
import { PlaceResults } from './PlaceResults';
import { PlanPurpose } from './purpose';
import { PLACE_ROW_TEXT_INSET, SavedPlaceRow } from './rows';
import { useDebouncedValue } from './useDebouncedValue';
import { usePlaceSearch } from './usePlaceSearch';

const purposeCopy: Record<PlanPurpose, { title: string; savedTitle: string }> = {
  [PlanPurpose.Ride]: { title: 'Plan a ride', savedTitle: 'Start from a saved place' },
  [PlanPurpose.Commute]: { title: 'Add commute', savedTitle: 'Saved places' },
};

const DEBOUNCE_MS = 300;

interface FieldState {
  text: string;
  endpoint: JourneyEndpoint | null;
}

const EMPTY_FIELD: FieldState = { text: '', endpoint: null };

function destinationFromParams(params: {
  toLabel?: string;
  toDetail?: string;
  toLat?: string;
  toLng?: string;
}): FieldState | null {
  const lat = Number(params.toLat);
  const lng = Number(params.toLng);
  if (!params.toLabel || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    text: params.toLabel,
    endpoint: {
      label: params.toLabel,
      detail: params.toDetail ? params.toDetail : null,
      lat,
      lng,
    },
  };
}

function toPurpose(value: string | undefined): PlanPurpose {
  return value === PlanPurpose.Commute ? PlanPurpose.Commute : PlanPurpose.Ride;
}

/** Start and destination by hand: a ride without location, or a new saved commute. */
export function PlanScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    purpose?: string;
    toLabel?: string;
    toDetail?: string;
    toLat?: string;
    toLng?: string;
  }>();
  const purpose = toPurpose(params.purpose);
  const presetDestination = destinationFromParams(params);
  const { title, savedTitle } = purposeCopy[purpose];
  const { status, request } = useLocationPermission();
  const position = useCurrentPosition();
  const commutes = useCommutes();
  const setRequest = useJourney((state) => state.setRequest);

  const [fields, setFields] = useState<Record<PlanField, FieldState>>({
    [PlanField.From]: EMPTY_FIELD,
    [PlanField.To]: presetDestination ?? EMPTY_FIELD,
  });
  const [focused, setFocused] = useState<PlanField | null>(null);
  const [name, setName] = useState('');
  const [limitReached, setLimitReached] = useState(false);

  const searching = focused && !fields[focused].endpoint ? fields[focused].text.trim() : '';
  const query = useDebouncedValue(searching, DEBOUNCE_MS);
  const places = usePlaceSearch(query, position ?? LOOP);
  const saved = useMemo(() => savedPlaces(commutes), [commutes]);

  const locationOff =
    purpose === PlanPurpose.Ride && status !== null && status !== LocationPermission.Granted
      ? status
      : null;
  const from = fields[PlanField.From].endpoint;
  const to = fields[PlanField.To].endpoint;
  const canSave = from !== null && to !== null && validateName(name) === null;

  const fill = (field: PlanField, endpoint: JourneyEndpoint) => {
    const next = { ...fields, [field]: { text: endpoint.label, endpoint } };
    setFields(next);
    setFocused(null);
    Keyboard.dismiss();
    const origin = next[PlanField.From].endpoint;
    const destination = next[PlanField.To].endpoint;
    if (purpose === PlanPurpose.Ride && origin && destination) {
      setRequest({ origin: { kind: OriginKind.Place, ...origin }, destination, commuteId: null });
      router.navigate('/results');
    }
  };

  const fillFromSaved = (endpoint: JourneyEndpoint) =>
    fill(focused ?? (from ? PlanField.To : PlanField.From), endpoint);

  const save = () => {
    if (!from || !to) {
      return;
    }
    const result = addCommute({
      name,
      origin: { placeName: from.label, detail: from.detail, lat: from.lat, lng: from.lng },
      destination: { placeName: to.label, detail: to.detail, lat: to.lat, lng: to.lng },
    });
    if (result.ok) {
      router.back();
    } else if (result.error === CommuteStoreError.Limit) {
      setLimitReached(true);
    }
  };

  return (
    <SheetBackground>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View style={styles.header}>
          <AppText variant={TextVariant.LargeTitle} accessibilityRole="header">
            {title}
          </AppText>
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
            <AppText color={colors.accentText} style={styles.cancel}>
              Cancel
            </AppText>
          </Pressable>
        </View>

        {locationOff ? (
          <LocationOffCard permission={locationOff} onRequest={() => void request()} />
        ) : null}
        {purpose === PlanPurpose.Ride && status === LocationPermission.Granted && !position ? (
          <AppText variant={TextVariant.Caption} style={styles.notice}>
            We don&apos;t have a current location. Enter a starting address.
          </AppText>
        ) : null}

        <EndpointFields
          values={{ [PlanField.From]: fields.from.text, [PlanField.To]: fields.to.text }}
          focused={focused}
          onChangeText={(field, text) =>
            setFields((current) => ({ ...current, [field]: { text, endpoint: null } }))
          }
          onFocus={setFocused}
          onBlur={(field) => setFocused((current) => (current === field ? null : current))}
        />

        {focused && query.length >= MIN_QUERY_LENGTH ? (
          <PlaceResults
            places={places}
            from={position}
            onChoose={({ name: placeName, address, lat, lng }) =>
              fill(focused, { label: placeName, detail: address, lat, lng })
            }
          />
        ) : null}

        {saved.length > 0 ? (
          <SettingsSection title={savedTitle} separatorInset={PLACE_ROW_TEXT_INSET}>
            {saved.map((place) => (
              <SavedPlaceRow
                key={`${place.label}-${place.lat}-${place.lng}`}
                place={place}
                distanceMeters={position ? haversineMeters(position, place) : null}
                onPress={() => fillFromSaved(place)}
              />
            ))}
          </SettingsSection>
        ) : null}

        {purpose === PlanPurpose.Commute ? (
          <>
            <SettingsSection title="Name">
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
                style={styles.nameInput}
              />
            </SettingsSection>
            {limitReached ? (
              <AppText variant={TextVariant.Caption} color={colors.danger} style={styles.notice}>
                You can save up to 10 commutes.
              </AppText>
            ) : null}
            <View style={styles.save}>
              <Button label="Save commute" disabled={!canSave} onPress={save} />
            </View>
          </>
        ) : null}

        {locationOff ? (
          <AppText variant={TextVariant.Caption} style={styles.notice}>
            Trip mode can&apos;t follow you without location. You&apos;ll still get the stations and
            route.
          </AppText>
        ) : null}
      </ScrollView>
    </SheetBackground>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 14,
    paddingHorizontal: layout.screenMargin,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  cancel: {
    fontSize: 17,
  },
  nameInput: {
    ...textStyles[TextVariant.Body],
    color: colors.textPrimary,
    fontSize: 17,
    height: 52,
    paddingHorizontal: ROW_PADDING,
  },
  notice: {
    marginHorizontal: ROW_PADDING,
  },
  save: {
    marginTop: 8,
  },
});
