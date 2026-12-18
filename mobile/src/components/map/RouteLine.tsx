import { Polyline } from 'react-native-maps';
import { colors } from '@/theme/colors';
import { toMapLatLng } from '@/utils/map/camera';
import { withAlpha } from '@/utils/map/color';
import { RouteState, RouteStyle, type SceneRoute } from '@/types/mapTypes';

export type RouteLineProps = Pick<SceneRoute, 'style' | 'state' | 'points'>;

interface Stroke {
  color: string;
  width: number;
  dash?: number[];
}

const strokesByStyle: Record<RouteStyle, readonly Stroke[]> = {
  [RouteStyle.Walk]: [{ color: colors.textMuted, width: 5, dash: [0, 9] }],
  [RouteStyle.Ride]: [
    { color: colors.ink, width: 12 },
    { color: colors.accentText, width: 7 },
  ],
};

const strokeColorByState: Record<RouteState, (stroke: Stroke, outline: boolean) => string> = {
  [RouteState.Active]: ({ color }) => color,
  [RouteState.Upcoming]: ({ color }) => withAlpha(color, 0.4),
  [RouteState.Completed]: ({ color }, outline) =>
    withAlpha(outline ? color : colors.textTertiary, 0.55),
};

export function RouteLine({ style, state, points }: RouteLineProps) {
  const strokes = strokesByStyle[style];
  const coordinates = points.map(toMapLatLng);

  return strokes.map((stroke, index) => (
    <Polyline
      key={index}
      coordinates={coordinates}
      strokeColor={strokeColorByState[state](stroke, index < strokes.length - 1)}
      strokeWidth={stroke.width}
      lineDashPattern={stroke.dash}
      lineCap="round"
      lineJoin="round"
    />
  ));
}
