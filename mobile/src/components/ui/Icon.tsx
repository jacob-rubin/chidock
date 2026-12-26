import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme/colors';

export enum IconName {
  Bike = 'bike',
  Bolt = 'bolt',
  Dock = 'dock',
  Walk = 'walk',
  Search = 'search',
  Sliders = 'sliders',
  Plus = 'plus',
  Clock = 'clock',
  Locate = 'locate',
  LocationOff = 'locationOff',
  Back = 'back',
  Chevron = 'chevron',
  ArrowRight = 'arrowRight',
  ArrowDown = 'arrowDown',
  Close = 'close',
  Star = 'star',
  TurnRight = 'turnRight',
  TurnLeft = 'turnLeft',
  Straight = 'straight',
  CheckCircle = 'checkCircle',
  Check = 'check',
  Pin = 'pin',
  PinOff = 'pinOff',
  Unlock = 'unlock',
  Refresh = 'refresh',
  Warning = 'warning',
  CloudOff = 'cloudOff',
  Privacy = 'privacy',
  Support = 'support',
}

type IconElement =
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; rx: number }
  | { kind: 'path'; d: string; filled?: boolean };

const circle = (cx: number, cy: number, r: number): IconElement => ({ kind: 'circle', cx, cy, r });
const path = (d: string, filled = false): IconElement => ({ kind: 'path', d, filled });
const rect = (x: number, y: number, width: number, height: number, rx: number): IconElement => ({
  kind: 'rect',
  x,
  y,
  width,
  height,
  rx,
});

const iconElements: Record<IconName, readonly IconElement[]> = {
  [IconName.Bike]: [
    circle(6, 16, 3.5),
    circle(18, 16, 3.5),
    path('M6 16l4-7h5l3 7M10 9l3 7H6M14 6h3'),
  ],
  [IconName.Bolt]: [path('M13 2L4.5 13.5h6L9.5 22 19.5 10.5h-6L13 2z', true)],
  [IconName.Dock]: [path('M5 20V9a7 7 0 0 1 14 0v11M9 20v-7M15 20v-7')],
  [IconName.Walk]: [circle(13, 4.5, 1.8), path('M10 21l2-6 3 3v3M12 15l1-6-3 1-2 3M13 9l2 3h3')],
  [IconName.Search]: [circle(11, 11, 7), path('M20 20l-4-4')],
  [IconName.Sliders]: [path('M4 7h10M18 7h2M4 17h4M12 17h8'), circle(16, 7, 2), circle(10, 17, 2)],
  [IconName.Plus]: [path('M12 5v14M5 12h14')],
  [IconName.Clock]: [circle(12, 12, 8), path('M12 8v4l3 2')],
  [IconName.Locate]: [path('M20.5 3.5L3.5 10.6l7.3 2.1 2.1 7.3z', true)],
  [IconName.LocationOff]: [path('M20.5 3.5L3.5 10.6l7.3 2.1 2.1 7.3z', true), path('M3 3l18 18')],
  [IconName.Back]: [path('M15 5l-7 7 7 7')],
  [IconName.Chevron]: [path('M9 5l7 7-7 7')],
  [IconName.ArrowRight]: [path('M5 12h14M13 6l6 6-6 6')],
  [IconName.ArrowDown]: [path('M12 5v14M6 13l6 6 6-6')],
  [IconName.Close]: [path('M6 6l12 12M18 6L6 18')],
  [IconName.Star]: [path('M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z')],
  [IconName.TurnRight]: [path('M7 20v-7a4 4 0 0 1 4-4h8M15 5l4 4-4 4')],
  [IconName.TurnLeft]: [path('M17 20v-7a4 4 0 0 0-4-4H5M9 5L5 9l4 4')],
  [IconName.Straight]: [path('M12 20V5M6 11l6-6 6 6')],
  [IconName.CheckCircle]: [circle(12, 12, 9), path('M8 12l3 3 5-6')],
  [IconName.Check]: [path('M5 12.5l4.5 4.5L19 7.5')],
  [IconName.Pin]: [path('M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z'), circle(12, 10, 2)],
  [IconName.PinOff]: [path('M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z'), path('M4 4l16 16')],
  [IconName.Unlock]: [rect(5, 11, 14, 9, 2), path('M8 11V8a4 4 0 0 1 7.5-2')],
  [IconName.Refresh]: [path('M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5')],
  [IconName.Warning]: [path('M12 4l9 16H3zM12 10v4M12 17v.5')],
  [IconName.CloudOff]: [
    path('M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18z'),
    path('M4 4l16 16'),
  ],
  [IconName.Privacy]: [
    path(
      'M7 14V7.5a1.5 1.5 0 0 1 3 0V11M10 11V5a1.5 1.5 0 0 1 3 0v6M13 11V6a1.5 1.5 0 0 1 3 0v6M16 12V9a1.5 1.5 0 0 1 3 0v6a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4.3 14a1.5 1.5 0 0 1 2.5-1.6L7 14',
    ),
  ],
  [IconName.Support]: [
    circle(12, 12, 9),
    path('M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.5v.5'),
  ],
};

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function Icon({
  name,
  size = 22,
  color = colors.textPrimary,
  strokeWidth = 2.4,
}: IconProps) {
  return (
    <Svg
      accessibilityLabel={name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconElements[name].map((element, index) => {
        switch (element.kind) {
          case 'circle':
            return <Circle key={index} cx={element.cx} cy={element.cy} r={element.r} />;
          case 'rect':
            return (
              <Rect
                key={index}
                x={element.x}
                y={element.y}
                width={element.width}
                height={element.height}
                rx={element.rx}
              />
            );
          case 'path':
            return (
              <Path
                key={index}
                d={element.d}
                fill={element.filled ? color : 'none'}
                stroke={element.filled ? 'none' : color}
              />
            );
        }
      })}
    </Svg>
  );
}
