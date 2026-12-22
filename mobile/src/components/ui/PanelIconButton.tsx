import { Button, Image } from '@expo/ui/swift-ui';
import {
  accessibilityLabel as accessibilityLabelModifier,
  buttonBorderShape,
  buttonStyle,
  font,
  frame,
} from '@expo/ui/swift-ui/modifiers';
import { isGlassEffectAPIAvailable } from 'expo-glass-effect';
import type { IconName } from './Icon';
import { SwiftUIHost } from './SwiftUIHost';
import { symbols } from './symbols';

export interface PanelIconButtonProps {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
}

/** A small round button inside a panel or banner, such as Close. */
export function PanelIconButton({ icon, accessibilityLabel, onPress }: PanelIconButtonProps) {
  return (
    <SwiftUIHost matchContents>
      <Button
        onPress={onPress}
        modifiers={[
          buttonStyle(isGlassEffectAPIAvailable() ? 'glass' : 'bordered'),
          buttonBorderShape('circle'),
          accessibilityLabelModifier(accessibilityLabel),
        ]}
      >
        <Image
          systemName={symbols[icon]}
          modifiers={[font({ size: 14, weight: 'semibold' }), frame({ width: 18, height: 18 })]}
        />
      </Button>
    </SwiftUIHost>
  );
}
