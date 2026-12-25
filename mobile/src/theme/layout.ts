// Fits two-digit classic and e-bike counts at the largest text size.
const STATION_PILL_WIDTH = 120;

export const layout = {
  screenMargin: 16,
  controlGap: 10,
  searchBarHeight: 54,
  topBarHeight: 50,
  chipHeight: 40,
  stationPillWidth: STATION_PILL_WIDTH,
  stationPinHalfWidth: 22 + 8 + STATION_PILL_WIDTH, // Pin radius, gap and count pill.
  // Keeps a station pin clear of the panel and of Apple's logo just above it.
  fitGapAbovePanel: 48,
  panelInset: 8,
  panelRadius: 42,
  cardRadius: 24,
  buttonHeight: 54,
  closeButtonSize: 32,
  maneuverTileSize: 50,
} as const;
