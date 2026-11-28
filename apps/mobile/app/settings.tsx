import { MAX_THRESHOLD, MIN_THRESHOLD } from '@chidock/shared/mobile';
import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { PlanPurpose } from '../src/search/purpose';
import { AddCommuteRow } from '../src/settings/AddCommuteRow';
import { COMMUTE_ROW_TEXT_INSET, CommuteRow, EmptyCommutesRow } from '../src/settings/CommuteRow';
import { SettingsHeader } from '../src/settings/SettingsHeader';
import { SettingsSection } from '../src/settings/SettingsSection';
import { SheetBackground } from '../src/settings/SheetBackground';
import { StationDataRow } from '../src/settings/StationDataRow';
import { StepperRow } from '../src/settings/StepperRow';
import { MAX_COMMUTES } from '../src/storage/commuteRules';
import { useCommutes } from '../src/storage/commutesStore';
import { useSettings } from '../src/storage/settingsStore';
import { colors } from '../src/theme/colors';
import { layout } from '../src/theme/layout';

export default function SettingsScreen() {
  const minBikes = useSettings((state) => state.minBikes);
  const minDocks = useSettings((state) => state.minDocks);
  const setMinBikes = useSettings((state) => state.setMinBikes);
  const setMinDocks = useSettings((state) => state.setMinDocks);
  const commutes = useCommutes();

  return (
    <SheetBackground>
      <ScrollView contentContainerStyle={styles.content}>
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

const styles = StyleSheet.create({
  content: {
    paddingBottom: 40,
    paddingHorizontal: layout.screenMargin,
    paddingTop: 28,
  },
});
