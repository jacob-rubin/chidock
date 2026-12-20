import { IconName } from '@/components/ui/Icon';
import { StepRowIcon } from '@/types/trip/tripTypes';

export const stepIcons: Record<StepRowIcon, IconName> = {
  [StepRowIcon.TurnRight]: IconName.TurnRight,
  [StepRowIcon.TurnLeft]: IconName.TurnLeft,
  [StepRowIcon.Straight]: IconName.Straight,
  [StepRowIcon.Pin]: IconName.Pin,
  [StepRowIcon.Dock]: IconName.Dock,
};
