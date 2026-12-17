import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout } from '@/lib/theme/layout';
import { AppText } from '@/components/ui/AppText';
import { IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Panel } from '@/components/ui/Panel';

// Placeholder until FE-06 builds trip mode.
export function TripScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen} pointerEvents="box-none">
      <View style={[styles.top, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
        <IconButton
          icon={IconName.Back}
          size={50}
          accessibilityLabel="Back"
          onPress={() => router.back()}
        />
      </View>
      <Panel>
        <AppText style={styles.text}>Trip mode is coming soon.</AppText>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  top: {
    flexDirection: 'row',
    paddingHorizontal: layout.screenMargin,
  },
  text: {
    paddingVertical: 18,
    textAlign: 'center',
  },
});
