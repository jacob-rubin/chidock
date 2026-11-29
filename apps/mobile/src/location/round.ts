import type { LatLng } from '@chidock/shared/mobile';

/** About 100 m, so small moves reuse cached answers and requests carry no precise position. */
export function roundLatLng({ lat, lng }: LatLng): LatLng {
  return { lat: Number(lat.toFixed(3)), lng: Number(lng.toFixed(3)) };
}
