import { StationMode } from '@chidock/shared/mobile';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { commuteIconStyles } from '@/components/commute/iconStyles';
import { DEFAULT_SPAN_METERS, LOOP } from '@/constants/mapCenter';
import { LocationPermission } from '@/types/locationPermission';
import { useLocationPermission } from '@/stores/locationStore';
import { colors } from '@/theme/colors';
import { IconName } from '@/components/ui/Icon';
import { midpoint, regionFor, toMapLatLng } from '@/utils/map/camera';
import { CommuteOriginMarker } from './CommuteOriginMarker';
import { DestinationMarker } from './DestinationMarker';
import { LegTimeLabel } from './LegTimeLabel';
import { RouteLine } from './RouteLine';
import {
  CameraKind,
  MarkerKind,
  MarkerTone,
  RouteStyle,
  type SceneCamera,
  type SceneMarker,
} from '@/types/mapTypes';
import { useMapScene } from '@/stores/mapStore';
import { StationCountMarker } from './StationCountMarker';
import { StationPinMarker } from './StationPinMarker';

const CAMERA_ANIMATION_MS = 500;

const markerViews: Record<MarkerKind, (marker: SceneMarker) => ReactNode> = {
  [MarkerKind.NearbyStation]: ({ count = 0, tone = MarkerTone.Normal }) => (
    <StationCountMarker count={count} tone={tone} />
  ),
  [MarkerKind.Pickup]: ({ count }) => <StationPinMarker mode={StationMode.Pickup} count={count} />,
  [MarkerKind.Dropoff]: ({ count }) => (
    <StationPinMarker mode={StationMode.Dropoff} count={count} />
  ),
  [MarkerKind.Destination]: ({ icon }) => (
    <DestinationMarker icon={icon && commuteIconStyles[icon].icon} />
  ),
  [MarkerKind.CommuteOrigin]: ({ icon, label }) => (
    <CommuteOriginMarker icon={icon && commuteIconStyles[icon].icon} label={label} />
  ),
};

const routeLabels: Record<RouteStyle, { icon?: IconName; color: string }> = {
  [RouteStyle.Walk]: { color: colors.textPrimary },
  [RouteStyle.Ride]: { icon: IconName.Bike, color: colors.accentText },
};

function applyCamera(map: MapView, camera: SceneCamera, animated: boolean): void {
  switch (camera.kind) {
    case CameraKind.Center:
      map.animateToRegion(
        regionFor(camera.at, camera.spanMeters),
        animated ? CAMERA_ANIMATION_MS : 0,
      );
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
  const granted = useLocationPermission() === LocationPermission.Granted;
  const map = useRef<MapView>(null);

  const [ready, setReady] = useState(false);
  const moved = useRef(false);
  const initialRegion =
    camera?.kind === CameraKind.Center
      ? regionFor(camera.at, camera.spanMeters)
      : regionFor(LOOP, DEFAULT_SPAN_METERS);

  // MapKit applies initialRegion as rendering starts, overwriting earlier camera commands.
  useEffect(() => {
    if (ready && camera && map.current) {
      applyCamera(map.current, camera, moved.current);
      moved.current = true;
    }
  }, [camera, ready]);

  return (
    <View className="absolute inset-0">
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        onMapReady={() => setReady(true)}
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
        <View testID="map-dim" pointerEvents="none" className="absolute inset-0 bg-black/40" />
      ) : null}
    </View>
  );
}
