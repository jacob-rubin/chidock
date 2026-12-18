import type { LatLng } from '@chidock/shared/mobile';

/** Nearby and search use about 100 m precision. Trip plans use about 1 m. */
export function roundLatLng({ lat, lng }: LatLng, decimals = 3): LatLng {
  return { lat: Number(lat.toFixed(decimals)), lng: Number(lng.toFixed(decimals)) };
}
