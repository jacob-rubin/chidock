import { useState } from 'react';
import { Slot } from 'expo-router';
import { View } from 'react-native';
import { useMapScene } from '@/stores/mapStore';
import { useLaunchRouting } from '@/hooks/useLaunchRouting';
import { MapCanvas } from '@/components/map/MapCanvas';

/** One persistent map; home, results, route, and trip draw over it and describe it through the scene. */
export default function MapLayout() {
  useLaunchRouting();
  const hasCamera = useMapScene((scene) => scene.camera !== null);
  const [mounted, setMounted] = useState(false);
  if (!mounted && hasCamera) setMounted(true);

  return (
    <View className="flex-1 bg-mapBase">
      {mounted ? <MapCanvas /> : null}
      <Slot />
    </View>
  );
}
