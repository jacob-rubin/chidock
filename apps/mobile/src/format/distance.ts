export function formatDistance(meters: number): string {
  const roundedMeters = Math.max(10, Math.round(meters / 10) * 10);

  if (roundedMeters < 1000) {
    return `${roundedMeters} m`;
  }

  return `${(roundedMeters / 1000).toFixed(1)} km`;
}
