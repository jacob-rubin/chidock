import { View } from 'react-native';
import { ApiFailureKind, type ApiFailure } from '@/lib/api/errors';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from './AppText';
import { Button } from './Button';
import { GlassSurface } from './GlassSurface';
import { Icon, IconName } from './Icon';

const CARD_RADIUS = 32;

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
    <GlassSurface radius={CARD_RADIUS} className="items-center p-[24px]">
      <View
        className="mb-[16px] h-[64px] w-[64px] items-center justify-center rounded-full bg-fillControl"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon name={IconName.CloudOff} size={28} color={colors.textMuted} />
      </View>
      <AppText
        variant={TextVariant.Headline}
        className="mb-[8px] text-center text-[22px] font-bold"
      >
        {title}
      </AppText>
      <AppText
        variant={TextVariant.BodySmall}
        color={colors.textSecondary}
        className="mb-[20px] text-center leading-[21px]"
      >
        {body}
      </AppText>
      <View className="self-stretch">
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
