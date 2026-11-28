import { StyleSheet, View } from 'react-native';
import { useSnapshotAge } from '../api/snapshotStatus';
import { formatAge } from '../format';
import { colors } from '../theme/colors';
import { AppText } from '../ui/AppText';
import { Icon, IconName } from '../ui/Icon';
import { ROW_PADDING } from './SettingsSection';

export function StationDataRow() {
  const age = useSnapshotAge();

  return (
    <View style={styles.row}>
      <Icon name={IconName.Clock} size={20} color={colors.textSecondary} />
      <AppText style={styles.label}>Refreshed every minute</AppText>
      <AppText color={colors.textSecondary} style={styles.age}>
        {age ? formatAge(age.ageSeconds) : '—'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: ROW_PADDING,
  },
  label: {
    flex: 1,
    fontSize: 17,
  },
  age: {
    fontSize: 15,
  },
});
