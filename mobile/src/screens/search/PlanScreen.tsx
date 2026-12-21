import { MAX_COMMUTES } from '@/constants/commuteLimits';
import { newCommute } from '@/utils/commutes/newCommute';
import { haversineMeters } from '@chidock/shared/mobile';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOOP } from '@/constants/mapCenter';
import { usePlaceSearch } from '@/hooks/queries/usePlaceSearch';
import { savedPlaces } from '@/utils/commutes/savedPlaces';
import { OriginKind, type JourneyEndpoint } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { LocationPermission } from '@/types/locationPermission';
import {
  useCurrentPosition,
  useLocationPermission,
  useLocationStore,
} from '@/stores/locationStore';
import { SettingsSection } from '@/components/ui/SettingsSection';
import { SheetBackground } from '@/components/ui/SheetBackground';
import { validateName } from '@/utils/commutes/commuteName';
import { CommuteStoreError, useCommutes, useCommutesStore } from '@/stores/commutesStore';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EndpointFields } from '@/components/search/EndpointFields';
import { LocationOffCard } from '@/components/search/LocationOffCard';
import { PlaceResults } from '@/components/search/PlaceResults';
import { PlanField, PlanPurpose } from '@/types/planTypes';
import { SavedPlaceRow } from '@/components/search/SavedPlaceRow';
import { PLACE_ROW_TEXT_INSET } from '@/components/search/SearchRow';

const purposeCopy: Record<PlanPurpose, { title: string; savedTitle: string }> = {
  [PlanPurpose.Ride]: { title: 'Plan a ride', savedTitle: 'Start from a saved place' },
  [PlanPurpose.Commute]: { title: 'Add commute', savedTitle: 'Saved places' },
};

interface FieldState {
  text: string;
  endpoint: JourneyEndpoint | null;
}

const EMPTY_FIELD: FieldState = { text: '', endpoint: null };

function toPurpose(value: string | undefined): PlanPurpose {
  return value === PlanPurpose.Commute ? PlanPurpose.Commute : PlanPurpose.Ride;
}

/** Start and destination by hand: a ride without location, or a new saved commute. */
export function PlanScreen({ initialDestination }: { initialDestination?: JourneyEndpoint }) {
  const insets = useSafeAreaInsets();
  const purpose = toPurpose(useLocalSearchParams<{ purpose?: string }>().purpose);
  const { title, savedTitle } = purposeCopy[purpose];
  const status = useLocationPermission();
  const position = useCurrentPosition();
  const commutes = useCommutes();
  const saved = useMemo(() => savedPlaces(commutes), [commutes]);

  const [fields, setFields] = useState<Record<PlanField, FieldState>>({
    [PlanField.From]: EMPTY_FIELD,
    [PlanField.To]: initialDestination
      ? { text: initialDestination.label, endpoint: initialDestination }
      : EMPTY_FIELD,
  });
  const [focused, setFocused] = useState<PlanField | null>(null);
  // A keyboard blur can precede the result press. Keep its target until selection or field change.
  const [activeField, setActiveField] = useState<PlanField | null>(null);
  const [name, setName] = useState('');
  const [limitReached, setLimitReached] = useState(false);

  const searching = activeField && !fields[activeField].endpoint ? fields[activeField].text : '';
  const places = usePlaceSearch(searching, position ?? LOOP);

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
    setActiveField(null);
    setFocused(null);
    Keyboard.dismiss();
    const origin = next[PlanField.From].endpoint;
    const destination = next[PlanField.To].endpoint;
    if (purpose === PlanPurpose.Ride && origin && destination) {
      useJourney.getState().setRequest({
        origin: { kind: OriginKind.Place, ...origin },
        destination,
        commuteId: null,
      });
      // Plan is a modal over the map. navigate() changes the map underneath and leaves this sheet up.
      router.dismissTo('/results');
    }
  };

  const fillFromSaved = (endpoint: JourneyEndpoint) =>
    fill(activeField ?? (from ? PlanField.To : PlanField.From), endpoint);

  const save = () => {
    if (!from || !to) {
      return;
    }
    const result = useCommutesStore.getState().addCommute(newCommute(name, from, to));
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
        contentContainerClassName="gap-[14px] px-[16px]"
        contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24 }}
      >
        <View className="mb-[4px] flex-row items-center justify-between">
          <AppText variant={TextVariant.LargeTitle} accessibilityRole="header">
            {title}
          </AppText>
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
            <AppText color={colors.accentText} className="text-[17px]">
              Cancel
            </AppText>
          </Pressable>
        </View>

        {locationOff ? (
          <LocationOffCard
            permission={locationOff}
            onRequest={() => void useLocationStore.getState().request()}
          />
        ) : null}

        {initialDestination && !locationOff && !from ? (
          <AppText variant={TextVariant.BodySmall} color={colors.textSecondary}>
            Enter a starting point to plan your ride.
          </AppText>
        ) : null}

        <EndpointFields
          values={{ [PlanField.From]: fields.from.text, [PlanField.To]: fields.to.text }}
          focused={focused}
          onChangeText={(field, text) =>
            setFields((current) => ({ ...current, [field]: { text, endpoint: null } }))
          }
          onFocus={(field) => {
            setFocused(field);
            setActiveField(field);
          }}
          onBlur={(field) => setFocused((current) => (current === field ? null : current))}
        />

        {activeField && places.isEnabled ? (
          <PlaceResults
            places={places}
            from={position}
            onChoose={({ name: placeName, address, lat, lng }) =>
              fill(activeField, { label: placeName, detail: address, lat, lng })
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
                onFocus={() => setActiveField(null)}
                onChangeText={setName}
                className="h-[52px] px-[16px] font-normal text-[17px] text-textPrimary"
              />
            </SettingsSection>
            {limitReached ? (
              <AppText variant={TextVariant.Caption} color={colors.danger} className="mx-[16px]">
                You can save up to {MAX_COMMUTES} commutes.
              </AppText>
            ) : null}
            <View className="mt-[8px]">
              <Button label="Save commute" disabled={!canSave} onPress={save} />
            </View>
          </>
        ) : null}

        {locationOff ? (
          <AppText variant={TextVariant.Caption} className="mx-[16px]">
            Trip mode can&apos;t follow you without location. You&apos;ll still get the stations and
            route.
          </AppText>
        ) : null}
      </ScrollView>
    </SheetBackground>
  );
}
