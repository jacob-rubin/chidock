import type { LatLng } from '@chidock/shared/mobile';
import { List } from '@expo/ui/swift-ui';
import { listStyle, scrollContentBackground, scrollDisabled } from '@expo/ui/swift-ui/modifiers';
import { useWindowDimensions } from 'react-native';
import { SettingsSection } from '@/components/ui/SettingsSection';
import { SwiftUIHost } from '@/components/ui/SwiftUIHost';
import type { SavedPlace } from '@/types/savedPlace';
import { RecentPlaceRow } from './RecentPlaceRow';

const ROW_HEIGHT = 60;
// Approximate the xxxLarge cap in SwiftUIHost when sizing rows from React Native.
const MAX_ROW_SCALE = 1.36;

export interface RecentPlacesProps {
  places: readonly SavedPlace[];
  from: LatLng | null;
  onChoose: (place: SavedPlace) => void;
}

export function RecentPlaces({ places, from, onChoose }: RecentPlacesProps) {
  const { fontScale } = useWindowDimensions();
  // In the outer ScrollView, matchContents collapses this non-scrolling SwiftUI list.
  const rowHeight = Math.ceil(ROW_HEIGHT * Math.min(Math.max(fontScale, 1), MAX_ROW_SCALE));

  if (places.length === 0) {
    return null;
  }

  return (
    <SettingsSection title="Recent">
      <SwiftUIHost style={{ height: places.length * rowHeight, alignSelf: 'stretch' }}>
        <List modifiers={[listStyle('plain'), scrollDisabled(), scrollContentBackground('hidden')]}>
          {places.map((place, index) => (
            <RecentPlaceRow
              key={`${place.label}-${place.lat}-${place.lng}`}
              number={index + 1}
              place={place}
              from={from}
              height={rowHeight}
              isLast={index === places.length - 1}
              onChoose={onChoose}
            />
          ))}
        </List>
      </SwiftUIHost>
    </SettingsSection>
  );
}
