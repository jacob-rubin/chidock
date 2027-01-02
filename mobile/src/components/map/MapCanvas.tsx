import { StationMode } from '@chidock/shared/mobile';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, type MapPressEvent, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_SPAN_METERS, LOOP } from '@/constants';
import { LocationPermission } from '@/types/locationPermission';
import { useLocationPermission } from '@/stores/locationStore';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';
import { IconName, type IconProps } from '@/components/ui/Icon';
import { midpoint, regionFor, toMapLatLng } from '@/utils/map/camera';
import { CommuteOriginMarker } from './CommuteOriginMarker';
import { DestinationMarker } from './DestinationMarker';
import { LegTimeLabel } from './LegTimeLabel';
import { RouteLine } from './RouteLine';
import {
  CameraKind,
  MarkerKind,
  RouteStyle,
  type SceneCamera,
  type SceneMarker,
} from '@/types/mapTypes';
import { useMapScene } from '@/stores/mapStore';
import { StationCountMarker } from './StationCountMarker';
import { StationPinMarker } from './StationPinMarker';

const CAMERA_ANIMATION_MS = 500;
const ATTRIBUTION_GAP = 8;
const MIN_FIT_PADDING = 32;

function markerView(marker: SceneMarker): ReactNode {
  switch (marker.kind) {
    case MarkerKind.NearbyStation:
      // The native marker never shrinks, so a fixed frame keeps a narrower pill on its station.
      return (
        <View
          testID="nearby-station"
          collapsable={false}
          className="items-center"
          style={{ width: layout.stationPillWidth }}
        >
          <StationCountMarker count={marker.count} ebikes={marker.ebikes} tone={marker.tone} />
        </View>
      );
    case MarkerKind.Pickup:
      return <StationPinMarker mode={StationMode.Pickup} pill={marker.pill} />;
    case MarkerKind.Dropoff:
      return <StationPinMarker mode={StationMode.Dropoff} pill={marker.pill} />;
    case MarkerKind.Destination:
      return <DestinationMarker />;
    case MarkerKind.CommuteOrigin:
      return <CommuteOriginMarker label={marker.label} />;
  }
}

const routeLabels: Record<RouteStyle, { icon?: IconProps['name']; color: string }> = {
  [RouteStyle.Walk]: { color: colors.textPrimary },
  [RouteStyle.Ride]: { icon: IconName.Bike, color: colors.accentText },
};

/** Routes start at their middle and are fitted to the screen once MapKit is ready. */
function startRegion(camera: SceneCamera): Region {
  return camera.kind === CameraKind.Center
    ? regionFor(camera.at, camera.spanMeters)
    : regionFor(midpoint(camera.points) ?? LOOP, DEFAULT_SPAN_METERS);
}

function applyCamera(
  map: MapView,
  camera: SceneCamera,
  animated: boolean,
  mapBottom: number,
): void {
  switch (camera.kind) {
    case CameraKind.Center:
      map.animateToRegion(
        regionFor(camera.at, camera.spanMeters),
        animated ? CAMERA_ANIMATION_MS : 0,
      );
      return;
    case CameraKind.Fit:
      map.fitToCoordinates(camera.points.map(toMapLatLng), {
        // MapKit adds edgePadding on top of mapPadding, so drop what mapPadding already reserves.
        edgePadding: {
          ...camera.padding,
          bottom: Math.max(MIN_FIT_PADDING, camera.padding.bottom - mapBottom),
        },
        animated,
      });
  }
}

/** The one map under every (map) screen; it draws whatever the current scene describes. */
export function MapCanvas() {
  const { markers, routes, camera, dimmed, bottomInset } = useMapScene();
  const insets = useSafeAreaInsets();
  const granted = useLocationPermission() === LocationPermission.Granted;
  const map = useRef<MapView>(null);
  const ignoreMapPress = useRef(false);

  // UIKit already adds the safe area to the map's layout margins.
  const mapBottom =
    dimmed || !bottomInset ? 0 : Math.max(0, bottomInset + ATTRIBUTION_GAP - insets.bottom);
  // Centered cameras ignore the padding, so only fitted cameras refit when it changes.
  const fitBottom = camera?.kind === CameraKind.Fit ? mapBottom : 0;

  // Wait for a camera so the map never opens in the wrong place, then stay mounted without one.
  const [firstCamera, setFirstCamera] = useState<SceneCamera | null>(null);
  if (camera && !firstCamera) setFirstCamera(camera);

  // MapKit applies initialRegion as rendering starts, overwriting earlier camera commands.
  const [ready, setReady] = useState(false);
  const moved = useRef(false);
  useEffect(() => {
    if (ready && camera && map.current) {
      applyCamera(map.current, camera, moved.current, fitBottom);
      moved.current = true;
    }
  }, [camera, ready, fitBottom]);

  if (!firstCamera) return null;

  return (
    <View className="absolute inset-0">
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={startRegion(firstCamera)}
        onMapReady={() => setReady(true)}
        mapPadding={{ top: 0, right: 16, bottom: mapBottom, left: 16 }}
        userInterfaceStyle="dark"
        showsUserLocation={granted}
        showsCompass={false}
        showsPointsOfInterests={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        onPress={(event: MapPressEvent) => {
          if (ignoreMapPress.current || event.nativeEvent.action === 'marker-press') {
            ignoreMapPress.current = false;
            return;
          }
          useMapScene.getState().clearNearbyStation();
        }}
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
            onPress={
              marker.kind === MarkerKind.NearbyStation
                ? () => {
                    ignoreMapPress.current = true;
                    useMapScene.getState().selectNearbyStation(marker.id);
                    setTimeout(() => {
                      ignoreMapPress.current = false;
                    }, 50);
                  }
                : undefined
            }
          >
            {markerView(marker)}
          </Marker>
        ))}
      </MapView>
      {dimmed ? (
        <View testID="map-dim" pointerEvents="none" className="absolute inset-0 bg-black/40" />
      ) : null}
    </View>
  );
}
