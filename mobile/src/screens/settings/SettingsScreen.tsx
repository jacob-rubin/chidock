import { MAX_THRESHOLD, MIN_THRESHOLD } from '@chidock/shared/mobile';
import { router } from 'expo-router';
import { ScrollView } from 'react-native';
import { PlanPurpose } from '@/types/planTypes';
import { AddCommuteRow } from '@/components/settings/AddCommuteRow';
import {
  COMMUTE_ROW_TEXT_INSET,
  CommuteRow,
  EmptyCommutesRow,
} from '@/components/settings/CommuteRow';
import { SettingsHeader } from '@/components/settings/SettingsHeader';
import { SettingsSection } from '@/components/ui/SettingsSection';
import { SheetBackground } from '@/components/ui/SheetBackground';
import { StationDataRow } from '@/components/settings/StationDataRow';
import { StepperRow } from '@/components/settings/StepperRow';
import { UnitRow } from '@/components/settings/UnitRow';
import { MAX_COMMUTES } from '@/constants/commuteLimits';
import { useCommutes } from '@/stores/commutesStore';
import { useSettings } from '@/stores/settingsStore';
import { colors } from '@/theme/colors';

export function SettingsScreen() {
  const minBikes = useSettings((state) => state.minBikes);
  const minDocks = useSettings((state) => state.minDocks);
  const distanceUnit = useSettings((state) => state.distanceUnit);
  const setMinBikes = useSettings((state) => state.setMinBikes);
  const setMinDocks = useSettings((state) => state.setMinDocks);
  const setDistanceUnit = useSettings((state) => state.setDistanceUnit);
  const commutes = useCommutes();

  return (
    <SheetBackground>
      <ScrollView contentContainerClassName="px-[16px] pb-[40px] pt-[28px]">
        <SettingsHeader onDone={() => router.back()} />
        <SettingsSection
          title="Station selection"
          caption="Counts classic bikes and e-bikes. Stations that aren't renting or returning, or haven't reported in 60 minutes, are always skipped."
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
        </SettingsSection>
        <SettingsSection
          title="Units"
          caption="Shows distances in miles and yards, or kilometers and meters."
        >
          <UnitRow value={distanceUnit} onChange={setDistanceUnit} />
        </SettingsSection>
        <SettingsSection
          title="Saved commutes"
          caption="Saved on this iPhone only. Pickup is always chosen near the commute's start."
          separatorInset={COMMUTE_ROW_TEXT_INSET}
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
        </SettingsSection>
        <SettingsSection title="Station data">
          <StationDataRow />
        </SettingsSection>
      </ScrollView>
    </SheetBackground>
  );
}
