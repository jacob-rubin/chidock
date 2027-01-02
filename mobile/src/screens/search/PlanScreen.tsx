import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Keyboard, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOOP } from '@/constants';
import { usePlaceSearch } from '@/hooks/queries/usePlaceSearch';
import { filterRecentPlaces } from '@/utils/search/recentPlaces';
import { OriginKind, type JourneyEndpoint } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { LocationPermission } from '@/types/locationPermission';
import { useChicagoLocation, useLocationStore } from '@/stores/locationStore';
import { FullScreenBackground } from '@/components/ui/FullScreenBackground';
import { useSavedPlace } from '@/stores/savedPlacesStore';
import { useRecentPlaces, useRecentPlacesStore } from '@/stores/recentPlacesStore';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind, ButtonSize } from '@/components/ui/Button';
import { EndpointFields } from '@/components/search/EndpointFields';
import { LocationOffCard } from '@/components/search/LocationOffCard';
import { PlaceResults } from '@/components/search/PlaceResults';
import { PlanField } from '@/types/planTypes';

interface FieldState {
  text: string;
  endpoint: JourneyEndpoint | null;
}

const EMPTY_FIELD: FieldState = { text: '', endpoint: null };

/** Start and destination by hand when live Chicago location isn't available. */
export function PlanScreen({ initialDestination }: { initialDestination?: JourneyEndpoint }) {
  const insets = useSafeAreaInsets();
  const { savedPlaceId } = useLocalSearchParams<{ savedPlaceId?: string }>();
  const savedPlace = useSavedPlace(savedPlaceId ?? '');
  const prefilled: FieldState | null = initialDestination
    ? { text: initialDestination.label, endpoint: initialDestination }
    : savedPlace
      ? { text: savedPlace.name, endpoint: savedPlace.place }
      : null;

  const { permission, position } = useChicagoLocation();

  const [fields, setFields] = useState<Record<PlanField, FieldState>>({
    [PlanField.From]: EMPTY_FIELD,
    [PlanField.To]: prefilled ?? EMPTY_FIELD,
  });
  const [focused, setFocused] = useState<PlanField | null>(null);
  // A keyboard blur can precede the result press. Keep its target until selection or field change.
  const [activeField, setActiveField] = useState<PlanField | null>(null);

  const searching = activeField && !fields[activeField].endpoint ? fields[activeField].text : '';
  const places = usePlaceSearch(searching, position ?? LOOP);
  const recent = filterRecentPlaces(useRecentPlaces(), searching);

  const locationOff =
    permission !== null && permission !== LocationPermission.Granted ? permission : null;
  const from = fields[PlanField.From].endpoint;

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
    if (origin && destination) {
      useJourney.getState().setRequest({
        origin: { kind: OriginKind.Place, ...origin },
        destination,
      });
      // Plan is a modal over the map. navigate() changes the map underneath and leaves this sheet up.
      router.dismissTo('/results');
    }
  };

  return (
    <FullScreenBackground>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerClassName="gap-[14px] px-[16px]"
        contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24 }}
      >
        <View className="mb-[4px] flex-row items-center justify-between">
          <AppText variant={TextVariant.LargeTitle} accessibilityRole="header">
            Plan a ride
          </AppText>
          <Button
            kind={ButtonKind.Text}
            size={ButtonSize.Compact}
            label="Cancel"
            onPress={() => router.back()}
          />
        </View>

        {locationOff ? (
          <LocationOffCard
            permission={locationOff}
            onRequest={() => void useLocationStore.getState().request()}
          />
        ) : null}

        {prefilled && !locationOff && !from ? (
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

        <PlaceResults places={places} recent={recent} from={position} onChoose={choose} />

        {locationOff ? (
          <AppText variant={TextVariant.Caption} className="mx-[16px]">
            Trip mode can&apos;t follow you without location. You&apos;ll still get the stations and
            route.
          </AppText>
        ) : null}
      </ScrollView>
    </FullScreenBackground>
  );
}
