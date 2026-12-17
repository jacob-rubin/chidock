import { StationMode } from '@chidock/shared/mobile';
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { LOOP } from '@/lib/geo/constants';
import { LocationPermission, useLocationPermission } from '@/lib/location/permission';
import { colors } from '@/lib/theme/colors';
import { IconName } from '@/components/ui/Icon';
import { midpoint, regionFor, toMapLatLng } from './camera';
import { CommuteOriginMarker } from './CommuteOriginMarker';
import { DestinationMarker } from './DestinationMarker';
import { LegTimeLabel } from './LegTimeLabel';
import { RouteLine } from './RouteLine';
import {
  CameraKind,
  MarkerKind,
  MarkerTone,
  RouteStyle,
  useMapScene,
  type SceneCamera,
  type SceneMarker,
} from './scene';
import { StationCountMarker } from './StationCountMarker';
import { StationPinMarker } from './StationPinMarker';

export const DEFAULT_SPAN_METERS = 1200;
const CAMERA_ANIMATION_MS = 500;

const markerViews: Record<MarkerKind, (marker: SceneMarker) => ReactNode> = {
  [MarkerKind.NearbyStation]: ({ count = 0, tone = MarkerTone.Normal }) => (
    <StationCountMarker count={count} tone={tone} />
  ),
  [MarkerKind.Pickup]: ({ count }) => <StationPinMarker mode={StationMode.Pickup} count={count} />,
  [MarkerKind.Dropoff]: ({ count }) => (
    <StationPinMarker mode={StationMode.Dropoff} count={count} />
  ),
  [MarkerKind.Destination]: ({ icon }) => <DestinationMarker icon={icon} />,
  [MarkerKind.CommuteOrigin]: ({ icon, label }) => (
    <CommuteOriginMarker icon={icon} label={label} />
  ),
};

const routeLabels: Record<RouteStyle, { icon?: IconName; color: string }> = {
  [RouteStyle.Walk]: { color: colors.textPrimary },
  [RouteStyle.Ride]: { icon: IconName.Bike, color: colors.accentText },
};

function applyCamera(map: MapView, camera: SceneCamera): void {
  switch (camera.kind) {
    case CameraKind.Center:
      map.animateToRegion(regionFor(camera.at, camera.spanMeters), CAMERA_ANIMATION_MS);
      return;
    case CameraKind.Fit:
      map.fitToCoordinates(camera.points.map(toMapLatLng), {
        edgePadding: camera.padding,
        animated: true,
      });
  }
}

/** The one map under every (map) screen; it draws whatever the current scene describes. */
export function MapCanvas() {
  const { markers, routes, camera, dimmed } = useMapScene();
  const granted = useLocationPermission().status === LocationPermission.Granted;
  const map = useRef<MapView>(null);

  useEffect(() => {
    if (camera && map.current) {
      applyCamera(map.current, camera);
    }
  }, [camera]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={regionFor(LOOP, DEFAULT_SPAN_METERS)}
        userInterfaceStyle="dark"
        showsUserLocation={granted}
        showsCompass={false}
        showsPointsOfInterests={false}
        pitchEnabled={false}
        toolbarEnabled={false}
      >
        {routes.map((route) => (
          <RouteLine key={route.id} style={route.style} state={route.state} points={route.points} />
        ))}
        {routes.map((route) => {
          const at = route.label ? midpoint(route.points) : null;
          return at && route.label ? (
            <Marker
              key={`${route.id}-label`}
              coordinate={toMapLatLng(at)}
              anchor={{ x: 0.5, y: 0.5 }}
            >
              <LegTimeLabel text={route.label} {...routeLabels[route.style]} />
            </Marker>
          ) : null;
        })}
        {markers.map((marker) => (
          <Marker
            key={`${marker.kind}-${marker.id}`}
            coordinate={toMapLatLng(marker.at)}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            {markerViews[marker.kind](marker)}
          </Marker>
        ))}
      </MapView>
      {dimmed ? (
        <View testID="map-dim" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dim: {
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
});
