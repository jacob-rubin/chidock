import { Host, type HostProps } from '@expo/ui/swift-ui';
import { dynamicTypeSize } from '@expo/ui/swift-ui/modifiers';

// Matches the text scaling limit in AppText.
const hostModifiers = [dynamicTypeSize({ max: 'xxxLarge' })];

/** The dark SwiftUI host every native control sits in. */
export function SwiftUIHost(props: Omit<HostProps, 'colorScheme' | 'modifiers'>) {
  return <Host {...props} colorScheme="dark" modifiers={hostModifiers} />;
}
