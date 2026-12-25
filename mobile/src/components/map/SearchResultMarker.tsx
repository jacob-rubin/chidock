import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { glass } from '@/theme/glass';

/** A listed place, numbered like its row. */
export function SearchResultMarker({ number }: { number: number }) {
  return (
    <View
      testID="search-result-marker"
      className="h-[30px] w-[30px] items-center justify-center rounded-full border-[2px] border-white bg-danger"
      style={glass.buttonShadow}
    >
      <AppText className="!text-[14px] font-bold" maxFontSizeMultiplier={1}>
        {number}
      </AppText>
    </View>
  );
}
