export enum BikeKind {
  Classic = 'classic',
  Electric = 'electric',
}

export interface BikeCount {
  kind: BikeKind;
  count: number;
}

const bikeLabels: Record<BikeKind, string> = {
  [BikeKind.Classic]: 'classic',
  [BikeKind.Electric]: 'e-bike',
};

/** Classic then electric, leaving out a type with none unless the station is empty. */
export function bikeCountItems(bikes: number, ebikes: number): BikeCount[] {
  // Clamp so a malformed feed count can never produce negative classic bikes.
  const electric = Math.min(ebikes, bikes);
  const items = [
    { kind: BikeKind.Classic, count: bikes - electric },
    { kind: BikeKind.Electric, count: electric },
  ].filter(({ count }) => count > 0);
  return items.length > 0 ? items : [{ kind: BikeKind.Classic, count: 0 }];
}

export function formatBikeSummary(bikes: number, ebikes: number): string {
  if (bikes === 0) {
    return '0 bikes';
  }
  return bikeCountItems(bikes, ebikes)
    .map(({ kind, count }) => `${count} ${bikeLabels[kind]}`)
    .join(' · ');
}
