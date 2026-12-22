import { CommuteIcon } from '@/types/commuteTypes';
import { IconName } from '@/components/ui/Icon';
import { colors } from '@/theme/colors';

export const commuteIconStyles: Record<
  CommuteIcon,
  { icon: IconName; backgroundClass: string; color: string }
> = {
  [CommuteIcon.Home]: {
    icon: IconName.Home,
    backgroundClass: 'bg-accent',
    color: colors.accent,
  },
  [CommuteIcon.Work]: {
    icon: IconName.Work,
    backgroundClass: 'bg-dropoff',
    color: colors.dropoff,
  },
  [CommuteIcon.Place]: {
    icon: IconName.Pin,
    backgroundClass: 'bg-fillControl',
    color: colors.fillControl,
  },
};
