import { PlacePreview } from '@/components/map/PlacePreview';
import { MAX_THRESHOLD, MIN_THRESHOLD } from '@chidock/shared/mobile';
import { Form, Section, Text } from '@expo/ui/swift-ui';
import { scrollContentBackground } from '@expo/ui/swift-ui/modifiers';
import { router } from 'expo-router';
import { PlanPurpose } from '@/types/planTypes';
import { AddCommuteRow } from '@/components/settings/AddCommuteRow';
import { CommuteRow, EmptyCommutesRow } from '@/components/settings/CommuteRow';
import { LinkRow } from '@/components/settings/LinkRow';
import { SettingsHeader } from '@/components/settings/SettingsHeader';
import { GlassSheet } from '@/components/ui/GlassSurface';
import { IconName } from '@/components/ui/Icon';
import { SwiftUIHost } from '@/components/ui/SwiftUIHost';
import { StationDataRow } from '@/components/settings/StationDataRow';
import { StepperRow } from '@/components/settings/StepperRow';
import { UnitRow } from '@/components/settings/UnitRow';
import { MAX_COMMUTES } from '@/constants';
import { openPrivacyPolicy, openSupport, SUPPORT_EMAIL } from '@/services/supportService';
import { useCommutes } from '@/stores/commutesStore';
import { useDistanceUnit, useSettings } from '@/stores/settingsStore';
import { colors } from '@/theme/colors';

export function SettingsScreen() {
  const minBikes = useSettings((state) => state.minBikes);
  const minDocks = useSettings((state) => state.minDocks);
  const distanceUnit = useDistanceUnit();
  const setMinBikes = useSettings((state) => state.setMinBikes);
  const setMinDocks = useSettings((state) => state.setMinDocks);
  const setDistanceUnit = useSettings((state) => state.setDistanceUnit);
  const commutes = useCommutes();

  return (
    <GlassSheet>
      <SettingsHeader onDone={() => router.back()} />
      <PlacePreview places={commutes.flatMap(({ origin, destination }) => [origin, destination])} />
      <SwiftUIHost style={{ flex: 1 }}>
        <Form modifiers={[scrollContentBackground('hidden')]}>
          <Section
            title="Station selection"
            footer={
              <Text>
                Counts classic bikes and e-bikes. Stations that aren&apos;t renting or returning, or
                haven&apos;t reported in 60 minutes, are always skipped.
              </Text>
            }
          >
            <StepperRow
              label="Minimum bikes at pickup"
              accessibilityName="minimum bikes"
              value={minBikes}
              min={MIN_THRESHOLD}
              max={MAX_THRESHOLD}
              color={colors.accentText}
              onChange={setMinBikes}
            />
            <StepperRow
              label="Minimum open docks at dropoff"
              accessibilityName="minimum docks"
              value={minDocks}
              min={MIN_THRESHOLD}
              max={MAX_THRESHOLD}
              color={colors.dropoffText}
              onChange={setMinDocks}
            />
          </Section>
          <Section
            title="Units"
            footer={<Text>Shows distances in miles and yards, or kilometers and meters.</Text>}
          >
            <UnitRow value={distanceUnit} onChange={setDistanceUnit} />
          </Section>
          <Section
            title="Saved commutes"
            footer={
              <Text>
                Saved on this iPhone only. Pickup is always chosen near the commute&apos;s start.
              </Text>
            }
          >
            {commutes.length > 0 ? (
              commutes.map((commute) => (
                <CommuteRow
                  key={commute.id}
                  commute={commute}
                  onPress={() =>
                    router.push({ pathname: '/commute/[id]', params: { id: commute.id } })
                  }
                />
              ))
            ) : (
              <EmptyCommutesRow />
            )}
            <AddCommuteRow
              disabled={commutes.length >= MAX_COMMUTES}
              onPress={() =>
                router.push({ pathname: '/plan', params: { purpose: PlanPurpose.Commute } })
              }
            />
          </Section>
          <Section title="Station data">
            <StationDataRow />
          </Section>
          <Section
            title="Privacy and support"
            footer={
              <Text>
                {`ChiDock sends your location and searches to its server and Apple Maps to find stations and plan routes. Our server doesn't keep them. Questions? Email ${SUPPORT_EMAIL}.`}
              </Text>
            }
          >
            <LinkRow
              label="Privacy policy"
              icon={IconName.Privacy}
              onPress={() => void openPrivacyPolicy()}
            />
            <LinkRow
              label="Get support"
              icon={IconName.Support}
              onPress={() => void openSupport()}
            />
          </Section>
          <Section title="Navigation notice">
            <Text>
              YOUR USE OF THIS REAL TIME ROUTE GUIDANCE APPLICATION IS AT YOUR SOLE RISK. LOCATION
              DATA MAY NOT BE ACCURATE.
            </Text>
          </Section>
        </Form>
      </SwiftUIHost>
    </GlassSheet>
  );
}
