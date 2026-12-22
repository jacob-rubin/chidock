import { Button, Image } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';
import { SwiftUIHost } from '@/components/ui/SwiftUIHost';
import { TextField } from '@/components/ui/TextField';

export interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
}

export function SearchField({ value, onChangeText }: SearchFieldProps) {
  return (
    <GlassSurface
      radius={layout.searchBarHeight / 2}
      interactive
      className="h-[54px] flex-1 flex-row items-center gap-[10px] pl-[20px] pr-[16px]"
    >
      <Icon name={IconName.Search} color={colors.textSecondary} />
      <View className="flex-1">
        <TextField
          accessibilityLabel="Search for a place"
          autoFocus
          height={layout.searchBarHeight}
          placeholder="Where to?"
          returnKey="search"
          value={value}
          onChangeText={onChangeText}
        />
      </View>
      {value ? (
        <SwiftUIHost matchContents>
          <Button
            onPress={() => onChangeText('')}
            modifiers={[buttonStyle('plain'), accessibilityLabel('Clear')]}
          >
            <Image systemName="xmark.circle.fill" size={20} color={colors.textTertiary} />
          </Button>
        </SwiftUIHost>
      ) : null}
    </GlassSurface>
  );
}
