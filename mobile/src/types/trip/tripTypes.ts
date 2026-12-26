import type { LatLng, StationMode } from '@chidock/shared/mobile';
import type { Station, TripLeg } from '@/services/api/types';
import type { JourneyRequest } from '@/types/journeyTypes';

export enum TripPhase {
  WalkToPickup = 'walk_to_pickup',
  Ride = 'ride',
  WalkToDestination = 'walk_to_destination',
  Arrived = 'arrived',
}

export enum HandoffTarget {
  Divvy = 'divvy',
  AppleMaps = 'apple_maps',
}

export enum CheckStatus {
  Ok = 'ok',
  /** Below the rider's minimum, kept by the rider or with no replacement. */
  Low = 'low',
  Stale = 'stale',
  Failed = 'failed',
}

export enum NoticeKind {
  RidingConfirmed = 'riding_confirmed',
  StationChanged = 'station_changed',
  ReplacementProposed = 'replacement_proposed',
  NoReplacement = 'no_replacement',
}

/** A station that meets the minimum and the two legs that reach it from the rider. */
export interface Replacement {
  station: Station;
  legs: [TripLeg, TripLeg];
  /** New walk minus the walk it replaces; may be negative. */
  extraWalkSeconds: number;
}

export type TripNotice =
  | { kind: NoticeKind.RidingConfirmed }
  | {
      kind: NoticeKind.StationChanged;
      mode: StationMode;
      previousName: string;
      extraWalkSeconds: number;
    }
  | { kind: NoticeKind.ReplacementProposed; mode: StationMode; replacement: Replacement }
  | { kind: NoticeKind.NoReplacement; mode: StationMode; lookupFailed: boolean };

export interface StationCheck {
  status: CheckStatus;
  /** When the counts were last read successfully; null before the first answer. */
  checkedAt: number | null;
}

export type PerStation<T> = Record<StationMode, T>;

export enum RentalReturn {
  Confirming = 'confirming',
  Cancelled = 'cancelled',
}

export interface ActiveTrip {
  version: 1;
  request: JourneyRequest;
  minBikes: number;
  minDocks: number;
  pickup: Station;
  dropoff: Station;
  /** Walk to the pickup, ride to the dropoff, walk to the destination. */
  legs: [TripLeg, TripLeg, TripLeg];
  phase: TripPhase;
  startedAt: number;
  arrivedAt: number | null;
  pendingHandoff: HandoffTarget | null;
  rentalReturn: RentalReturn | null;
  nearPickup: boolean;
  awaitingRideConfirmation: boolean;
  checks: PerStation<StationCheck | null>;
  /** The rider chose to keep a station below the minimum. */
  kept: PerStation<boolean>;
  replaced: PerStation<boolean>;
  notice: TripNotice | null;
}

export enum TripEventType {
  PositionUpdated = 'position_updated',
  HandoffOpened = 'handoff_opened',
  HandoffFailed = 'handoff_failed',
  RentalAnswered = 'rental_answered',
  Foregrounded = 'foregrounded',
  StationChecked = 'station_checked',
  StationBelowMinimum = 'station_below_minimum',
  CheckFailed = 'check_failed',
  RecheckRequested = 'recheck_requested',
  ProposalAccepted = 'proposal_accepted',
  ProposalDeclined = 'proposal_declined',
  NoticeDismissed = 'notice_dismissed',
  CommuteSaved = 'commute_saved',
  Ended = 'ended',
}

export type TripEvent =
  | { type: TripEventType.PositionUpdated; position: LatLng; at: number }
  | { type: TripEventType.HandoffOpened; target: HandoffTarget }
  | { type: TripEventType.HandoffFailed; target: HandoffTarget }
  | { type: TripEventType.RentalAnswered; unlocked: boolean; at: number }
  | { type: TripEventType.Foregrounded; position: LatLng | null; at: number }
  | {
      type: TripEventType.StationChecked;
      mode: StationMode;
      stationId: string;
      station: Station;
      stale: boolean;
      at: number;
    }
  | {
      type: TripEventType.StationBelowMinimum;
      mode: StationMode;
      stationId: string;
      /** Null when the station has left the feed. */
      station: Station | null;
      replacement: Replacement | null;
      /** The search for a replacement failed, so none was found. */
      lookupFailed: boolean;
      manual: boolean;
      at: number;
    }
  | { type: TripEventType.CheckFailed; mode: StationMode; stationId: string; at: number }
  | { type: TripEventType.RecheckRequested; mode: StationMode }
  | { type: TripEventType.ProposalAccepted; at: number }
  | { type: TripEventType.ProposalDeclined }
  | { type: TripEventType.NoticeDismissed }
  | { type: TripEventType.CommuteSaved; commuteId: string }
  | { type: TripEventType.Ended };

export enum TripEffectKind {
  Recheck = 'recheck',
  Persist = 'persist',
  Arrived = 'arrived',
  Ended = 'ended',
}

export type TripEffect =
  | { kind: TripEffectKind.Recheck; mode: StationMode; manual: boolean }
  | { kind: TripEffectKind.Persist }
  | { kind: TripEffectKind.Arrived }
  | { kind: TripEffectKind.Ended };

export enum StepRowIcon {
  TurnRight = 'turn_right',
  TurnLeft = 'turn_left',
  Straight = 'straight',
  Pin = 'pin',
  Dock = 'dock',
}

export enum StepRowState {
  Done = 'done',
  Current = 'current',
  Next = 'next',
}

export interface StepRow {
  text: string;
  icon: StepRowIcon;
  /** Polyline index where the row starts; -1 for the dock row before the last walk. */
  pathIndex: number;
  distanceMeters: number | null;
  /** Right-hand text that replaces the distance, such as "6 open". */
  detail: string | null;
}

export interface WindowRow extends StepRow {
  state: StepRowState;
}
