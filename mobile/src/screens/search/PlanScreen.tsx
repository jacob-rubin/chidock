import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOOP, MAX_COMMUTES } from '@/constants';
import { useSearchScene } from '@/hooks/map/useSearchScene';
import { usePlaceList } from '@/hooks/usePlaceList';
import { OriginKind, type JourneyEndpoint } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { LocationPermission } from '@/types/locationPermission';
import {
  useCurrentPosition,
  useLocationPermission,
  useLocationStore,
} from '@/stores/locationStore';
import { SettingsSection } from '@/components/ui/SettingsSection';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { validateName } from '@/utils/commutes/commuteName';
import { CommuteStoreError, useCommutesStore } from '@/stores/commutesStore';
import { useRecentPlacesStore } from '@/stores/recentPlacesStore';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind, ButtonSize } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { EndpointFields } from '@/components/search/EndpointFields';
import { LocationOffCard } from '@/components/search/LocationOffCard';
import { PlaceResults } from '@/components/search/PlaceResults';
import { SearchPanel } from '@/components/search/SearchPanel';
import { PlanField, PlanPurpose } from '@/types/planTypes';

const titles: Record<PlanPurpose, string> = {
  [PlanPurpose.Ride]: 'Plan a ride',
  [PlanPurpose.Commute]: 'Add commute',
};

interface FieldState {
  text: string;
  endpoint: JourneyEndpoint | null;
}

// The title and both fields, so pins stay below them.
const FIELDS_HEIGHT = 180;
const PIN_CLEARANCE = 24;

const EMPTY_FIELD: FieldState = { text: '', endpoint: null };

function toPurpose(value: string | undefined): PlanPurpose {
  return value === PlanPurpose.Commute ? PlanPurpose.Commute : PlanPurpose.Ride;
}

/** Start and destination by hand: a ride without location, or a new saved commute. */
export function PlanScreen({ initialDestination }: { initialDestination?: JourneyEndpoint }) {
  const insets = useSafeAreaInsets();
  const purpose = toPurpose(useLocalSearchParams<{ purpose?: string }>().purpose);
  const status = useLocationPermission();
  const position = useCurrentPosition();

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
  const list = usePlaceList(searching, position ?? LOOP);

  const locationOff =
    purpose === PlanPurpose.Ride && status !== null && status !== LocationPermission.Granted
      ? status
      : null;
  const from = fields[PlanField.From].endpoint;
  const to = fields[PlanField.To].endpoint;
  useSearchScene(
    { places: list.listed, origin: from, destination: to, position },
    FIELDS_HEIGHT + PIN_CLEARANCE,
  );
  const canSave = from !== null && to !== null && validateName(name) === null;

  const choose = (endpoint: JourneyEndpoint) => {
    const field = activeField ?? (from ? PlanField.To : PlanField.From);
    if (field === PlanField.To) {
      useRecentPlacesStore.getState().addRecentPlace(endpoint);
    }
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
      // Goes back to Results when Plan was opened from there, and replaces Plan otherwise.
      router.dismissTo('/results');
    }
  };

  const save = () => {
    if (!from || !to) {
      return;
    }
    const result = useCommutesStore.getState().addCommute({ name, origin: from, destination: to });
    if (result.ok) {
      router.back();
    } else if (result.error === CommuteStoreError.Limit) {
      setLimitReached(true);
    }
  };

  // While a field is active, the places need all the room the keyboard leaves.
  const choosing = activeField !== null;
  const showName = purpose === PlanPurpose.Commute && !choosing;
  const hasContent =
    showName ||
    (locationOff !== null && !choosing) ||
    list.listed.length > 0 ||
    list.search.isEnabled;

  return (
    <View className="flex-1" pointerEvents="box-none">
      <View className="px-panel" style={{ paddingTop: insets.top + 4 }} pointerEvents="box-none">
        <GlassSurface radius={layout.cardRadius} className="gap-[6px] p-[8px]">
          <View className="flex-row items-center justify-between pl-[10px]">
            <AppText variant={TextVariant.SheetTitle} accessibilityRole="header">
              {titles[purpose]}
            </AppText>
            <Button
              kind={ButtonKind.Text}
              size={ButtonSize.Compact}
              label="Cancel"
              onPress={() => router.back()}
            />
          </View>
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
          {initialDestination && !locationOff && !from && !choosing ? (
            <AppText
              variant={TextVariant.BodySmall}
              color={colors.textSecondary}
              className="px-[10px] pb-[4px]"
            >
              Enter a starting point to plan your ride.
            </AppText>
          ) : null}
        </GlassSurface>
      </View>

      <SearchPanel>
        {hasContent ? (
          <>
            {locationOff && !choosing ? (
              <View className="pt-[8px]">
                <LocationOffCard
                  permission={locationOff}
                  onRequest={() => void useLocationStore.getState().request()}
                />
              </View>
            ) : null}

            <PlaceResults list={list} from={position} onChoose={choose} />

            {showName ? (
              <>
                <SettingsSection title="Name">
                  <View className="px-[16px]">
                    <TextField
                      accessibilityLabel="Commute name"
                      autoCapitalize="words"
                      height={52}
                      placeholder="Home → Work"
                      returnKey="done"
                      value={name}
                      onChangeText={setName}
                    />
                  </View>
                </SettingsSection>
                {limitReached ? (
                  <AppText
                    variant={TextVariant.Caption}
                    color={colors.danger}
                    className="mx-[16px] mt-[8px]"
                  >
                    You can save up to {MAX_COMMUTES} commutes.
                  </AppText>
                ) : null}
                <View className="mt-[14px]">
                  <Button label="Save commute" disabled={!canSave} onPress={save} />
                </View>
              </>
            ) : null}

            {locationOff && !choosing ? (
              <AppText variant={TextVariant.Caption} className="mx-[16px] mt-[12px]">
                Trip mode can&apos;t follow you without location. You&apos;ll still get the stations
                and route.
              </AppText>
            ) : null}
          </>
        ) : null}
      </SearchPanel>
    </View>
  );
}
