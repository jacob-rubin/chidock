import { CommuteIcon } from '@/utils/commutes/commuteName';
import { IconName } from '@/components/ui/Icon';

export const commuteIconStyles: Record<CommuteIcon, { icon: IconName; backgroundClass: string }> = {
  [CommuteIcon.Home]: { icon: IconName.Home, backgroundClass: 'bg-accent' },
  [CommuteIcon.Work]: { icon: IconName.Work, backgroundClass: 'bg-dropoff' },
  [CommuteIcon.Place]: { icon: IconName.Pin, backgroundClass: 'bg-fillControl' },
};
