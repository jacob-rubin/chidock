import { CommuteIcon } from '@/types/commuteTypes';
import { IconName } from '@/components/ui/Icon';
import { colors } from '@/theme/colors';

export const commuteIconStyles: Record<CommuteIcon, { icon: IconName; color: string }> = {
  [CommuteIcon.Home]: {
    icon: IconName.Home,
    color: colors.accent,
  },
  [CommuteIcon.Work]: {
    icon: IconName.Work,
    color: colors.dropoff,
  },
  [CommuteIcon.Place]: {
    icon: IconName.Pin,
    color: colors.fillControl,
  },
};
