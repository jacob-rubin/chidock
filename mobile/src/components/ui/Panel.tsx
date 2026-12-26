import { ScrollView, View, type ViewProps } from 'react-native';
import { MapBottomOverlay } from '@/components/map/MapBottomOverlay';
import { layout } from '@/theme/layout';
import { GlassSurface } from './GlassSurface';

export function Panel({ children, className, style, ...props }: ViewProps) {
  return (
    <View
      {...props}
      pointerEvents="box-none"
      className={`flex-1 justify-end px-panel ${className ?? ''}`}
      style={[{ paddingTop: layout.mapAttributionHeight }, style]}
    >
      <MapBottomOverlay className="shrink">
        <GlassSurface radius={layout.panelRadius} className="shrink">
          <ScrollView
            className="grow-0"
            style={{ borderRadius: layout.panelRadius }}
            alwaysBounceVertical={false}
            keyboardShouldPersistTaps="handled"
          >
            <View className="gap-[10px] px-[14px] pb-[16px] pt-[10px]">{children}</View>
          </ScrollView>
        </GlassSurface>
      </MapBottomOverlay>
    </View>
  );
}
