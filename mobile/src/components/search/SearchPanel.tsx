import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { useMapBottomCover } from '@/hooks/map/useMapBottomCover';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { layout } from '@/theme/layout';

/**
 * The scrolling list under the map. It sits on the keyboard and leaves the rest to the map.
 * Render it even with nothing to show, so it hears the keyboard open.
 */
export function SearchPanel({ children }: { children: ReactNode | null }) {
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const gapBelow = Math.max(keyboardHeight, insets.bottom) + layout.panelInset;
  const onLayout = useMapBottomCover(gapBelow);

  return (
    <View
      className="flex-1 justify-end px-panel"
      style={{ paddingBottom: gapBelow }}
      pointerEvents="box-none"
    >
      <View onLayout={onLayout} className="max-h-[62%]">
        {children ? (
          <GlassSurface radius={layout.cardRadius} className="shrink overflow-hidden">
            <ScrollView
              className="shrink grow-0"
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerClassName="px-[8px] pb-[8px]"
            >
              {children}
            </ScrollView>
          </GlassSurface>
        ) : null}
      </View>
    </View>
  );
}
