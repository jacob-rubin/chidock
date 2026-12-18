import { Slot } from 'expo-router';
import { View } from 'react-native';
import { useLaunchRouting } from '@/hooks/screens/useLaunchRouting';
import { MapCanvas } from '@/components/map/MapCanvas';

/** One persistent map; home, results, route, and trip draw over it and describe it through the scene. */
export default function MapLayout() {
  useLaunchRouting();

  return (
    <View className="flex-1 bg-mapBase">
      <MapCanvas />
      <Slot />
    </View>
  );
}
