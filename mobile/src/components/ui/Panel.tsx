import { View, type ViewProps } from 'react-native';
import { useMapPadding } from '@/hooks/map/useMapPadding';
import { layout } from '@/theme/layout';
import { GlassSurface } from './GlassSurface';

export function Panel({ children, className, onLayout, ...props }: ViewProps) {
  return (
    <View
      {...props}
      className={`absolute bottom-panel left-panel right-panel ${className ?? ''}`}
      onLayout={useMapPadding(layout.panelInset, onLayout)}
    >
      <GlassSurface radius={layout.panelRadius}>
        <View className="gap-[10px] px-[14px] pb-[16px] pt-[10px]">{children}</View>
      </GlassSurface>
    </View>
  );
}
