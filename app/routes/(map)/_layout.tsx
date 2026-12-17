import { Slot } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useLaunchRouting } from '@/features/home/launch';
import { MapCanvas } from '@/components/map/MapCanvas';
import { colors } from '@/lib/theme/colors';

/** One persistent map; home, results, route, and trip draw over it and describe it through the scene. */
export default function MapLayout() {
  useLaunchRouting();

  return (
    <View style={styles.root}>
      <MapCanvas />
      <Slot />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.mapBase,
    flex: 1,
  },
});
