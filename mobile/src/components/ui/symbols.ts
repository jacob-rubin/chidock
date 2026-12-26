import type { Image } from '@expo/ui/swift-ui';
import type { ComponentProps } from 'react';
import { IconName } from './Icon';

type SymbolName = NonNullable<ComponentProps<typeof Image>['systemName']>;

/** The SF Symbol that stands for each icon inside SwiftUI controls. */
export const symbols: Record<IconName, SymbolName> = {
  [IconName.Bike]: 'bicycle',
  [IconName.Bolt]: 'bolt.fill',
  [IconName.Dock]: 'parkingsign',
  [IconName.Walk]: 'figure.walk',
  [IconName.Search]: 'magnifyingglass',
  [IconName.Sliders]: 'slider.horizontal.3',
  [IconName.Plus]: 'plus',
  [IconName.Clock]: 'clock',
  [IconName.Locate]: 'location.fill',
  [IconName.LocationOff]: 'location.slash.fill',
  [IconName.Back]: 'chevron.left',
  [IconName.Chevron]: 'chevron.right',
  [IconName.ArrowRight]: 'arrow.right',
  [IconName.ArrowDown]: 'arrow.down',
  [IconName.Close]: 'xmark',
  [IconName.Star]: 'star',
  [IconName.TurnRight]: 'arrow.turn.up.right',
  [IconName.TurnLeft]: 'arrow.turn.up.left',
  [IconName.Straight]: 'arrow.up',
  [IconName.CheckCircle]: 'checkmark.circle',
  [IconName.Check]: 'checkmark',
  [IconName.Pin]: 'mappin.and.ellipse',
  [IconName.PinOff]: 'mappin.slash',
  [IconName.Unlock]: 'lock.open',
  [IconName.Refresh]: 'arrow.clockwise',
  [IconName.Warning]: 'exclamationmark.triangle',
  [IconName.CloudOff]: 'icloud.slash',
  [IconName.Privacy]: 'hand.raised',
  [IconName.Support]: 'questionmark.circle',
};
