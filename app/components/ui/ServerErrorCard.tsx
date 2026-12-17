import { StyleSheet, View } from 'react-native';
import { ApiFailureKind, type ApiFailure } from '@/lib/api/errors';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from './AppText';
import { Button } from './Button';
import { GlassSurface } from './GlassSurface';
import { Icon, IconName } from './Icon';

const CARD_RADIUS = 32;
const ICON_CIRCLE_SIZE = 64;

export interface FailureCopy {
  title: string;
  body: string;
}

const UNREACHABLE: FailureCopy = {
  title: "Can't reach ChiDock",
  body: 'Live station data needs a connection. Check your signal or Wi-Fi and try again.',
};

// Screens with a better message for NotFound, Validation, or NoUsableStation handle those first.
const copyByKind: Record<ApiFailureKind, FailureCopy> = {
  [ApiFailureKind.Offline]: UNREACHABLE,
  [ApiFailureKind.Timeout]: UNREACHABLE,
  [ApiFailureKind.Unavailable]: UNREACHABLE,
  [ApiFailureKind.NotFound]: UNREACHABLE,
  [ApiFailureKind.Validation]: UNREACHABLE,
  [ApiFailureKind.NoUsableStation]: UNREACHABLE,
  [ApiFailureKind.RateLimited]: {
    title: 'Too many requests',
    body: 'ChiDock is getting a lot of requests from your network. Try again in a minute.',
  },
  [ApiFailureKind.AppCheck]: {
    title: "Can't verify this app",
    body: "ChiDock couldn't confirm this is the official app. Update to the latest version and try again.",
  },
};

export function failureCopy(kind: ApiFailureKind): FailureCopy {
  return copyByKind[kind];
}

export interface ServerErrorCardProps {
  failure: ApiFailure;
  onRetry: () => void;
  retrying?: boolean;
}

export function ServerErrorCard({ failure, onRetry, retrying = false }: ServerErrorCardProps) {
  const { title, body } = failureCopy(failure.kind);

  return (
    <GlassSurface radius={CARD_RADIUS} style={styles.card}>
      <View
        style={styles.iconCircle}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon name={IconName.CloudOff} size={28} color={colors.textMuted} />
      </View>
      <AppText variant={TextVariant.Headline} style={styles.title}>
        {title}
      </AppText>
      <AppText variant={TextVariant.BodySmall} color={colors.textSecondary} style={styles.body}>
        {body}
      </AppText>
      <View style={styles.action}>
        <Button
          label={retrying ? 'Trying…' : 'Try again'}
          icon={IconName.Refresh}
          onPress={onRetry}
          disabled={retrying}
        />
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    padding: 24,
  },
  iconCircle: {
    alignItems: 'center',
    backgroundColor: colors.fillControl,
    borderRadius: ICON_CIRCLE_SIZE / 2,
    height: ICON_CIRCLE_SIZE,
    justifyContent: 'center',
    marginBottom: 16,
    width: ICON_CIRCLE_SIZE,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  body: {
    lineHeight: 21,
    marginBottom: 20,
    textAlign: 'center',
  },
  action: {
    alignSelf: 'stretch',
  },
});
