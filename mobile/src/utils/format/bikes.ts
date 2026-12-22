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

export function bikeCountItems(bikes: number, ebikes = 0): BikeCount[] {
  const total = Math.max(0, bikes);
  if (total === 0) {
    return [{ kind: BikeKind.Classic, count: 0 }];
  }
  // Clamp so a malformed feed count can never produce negative classic bikes.
  const electric = Math.min(Math.max(0, ebikes), total);
  const classic = total - electric;
  const items: BikeCount[] = [];
  if (classic > 0) items.push({ kind: BikeKind.Classic, count: classic });
  if (electric > 0) items.push({ kind: BikeKind.Electric, count: electric });
  return items;
}

export function formatBikeSummary(bikes: number, ebikes = 0): string {
  if (bikes <= 0) {
    return '0 bikes';
  }
  return bikeCountItems(bikes, ebikes)
    .map(({ kind, count }) => `${count} ${bikeLabels[kind]}`)
    .join(' · ');
}
