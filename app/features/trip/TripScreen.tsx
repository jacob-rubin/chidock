import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Panel } from '@/components/ui/Panel';

// Placeholder until FE-06 builds trip mode.
export function TripScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1" pointerEvents="box-none">
      <View
        className="flex-row px-[16px]"
        style={{ paddingTop: insets.top + 4 }}
        pointerEvents="box-none"
      >
        <IconButton
          icon={IconName.Back}
          size={50}
          accessibilityLabel="Back"
          onPress={() => router.back()}
        />
      </View>
      <Panel>
        <AppText className="py-[18px] text-center">Trip mode is coming soon.</AppText>
      </Panel>
    </View>
  );
}
