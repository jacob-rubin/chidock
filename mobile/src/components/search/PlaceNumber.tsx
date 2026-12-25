import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';

/** The number a row shares with its pin on the map. */
export function PlaceNumber({ number }: { number: number }) {
  return (
    <View className="h-[32px] w-[32px] items-center justify-center rounded-full bg-danger">
      <AppText className="!text-[15px] font-bold" maxFontSizeMultiplier={1}>
        {number}
      </AppText>
    </View>
  );
}
