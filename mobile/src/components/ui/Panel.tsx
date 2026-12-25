import { View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMapBottomCover } from '@/hooks/map/useMapBottomCover';
import { layout } from '@/theme/layout';
import { GlassSurface } from './GlassSurface';

export function Panel({ children, className, style, ...props }: ViewProps) {
  const insets = useSafeAreaInsets();
  const bottom = layout.panelInset + insets.bottom;
  const onLayout = useMapBottomCover(bottom);

  return (
    <View
      onLayout={onLayout}
      {...props}
      className={`absolute left-panel right-panel ${className ?? ''}`}
      style={[{ bottom }, style]}
    >
      <GlassSurface radius={layout.panelRadius}>
        <View className="gap-[10px] px-[14px] pb-[16px] pt-[10px]">{children}</View>
      </GlassSurface>
    </View>
  );
}
