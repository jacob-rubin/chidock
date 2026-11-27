import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../src/theme/colors';
import { layout } from '../src/theme/layout';
import { TextVariant } from '../src/theme/type';
import { AppText } from '../src/ui/AppText';
import { Button } from '../src/ui/Button';
import { GlassSurface } from '../src/ui/GlassSurface';
import { Icon, IconName } from '../src/ui/Icon';

export default function PlaceholderScreen() {
  return (
    <SafeAreaView style={styles.screen}>
      <GlassSurface radius={layout.searchBarHeight / 2} style={styles.searchBar}>
        <Icon name={IconName.Search} color={colors.textTertiary} />
        <AppText color={colors.textTertiary}>Where to?</AppText>
      </GlassSurface>
      <View style={styles.title}>
        <AppText variant={TextVariant.SheetTitle}>ChiDock</AppText>
      </View>
      <Button label="Use my location" icon={IconName.Locate} onPress={() => undefined} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.mapBase,
    flex: 1,
    padding: layout.screenMargin,
  },
  searchBar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: layout.controlGap,
    height: layout.searchBarHeight,
    paddingHorizontal: 20,
  },
  title: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
});
