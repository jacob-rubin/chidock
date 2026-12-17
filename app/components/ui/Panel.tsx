import { View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout } from '@/lib/theme/layout';
import { GlassSurface } from './GlassSurface';

export function Panel({ children, className, style, ...props }: ViewProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      {...props}
      className={`absolute left-panel right-panel ${className ?? ''}`}
      style={[{ bottom: layout.panelInset + insets.bottom }, style]}
    >
      <GlassSurface radius={layout.panelRadius}>
        <View className="gap-[10px] px-[14px] pb-[16px] pt-[10px]">{children}</View>
      </GlassSurface>
    </View>
  );
}
