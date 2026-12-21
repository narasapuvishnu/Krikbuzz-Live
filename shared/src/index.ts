export type UserRole = 'fan' | 'admin';

export interface UserDTO {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export type ExtraType = 'none' | 'wide' | 'noball' | 'bye' | 'legbye';

export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'runout' | 'stumped';

export interface WicketInfo {
  isWicket: boolean;
  playerOut?: string;
  kind?: WicketKind;
  fielder?: string;
}

export interface ScoreSnapshot {
  innings: 1 | 2;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversFormatted: string;
  target: number | null;
}

export interface BallEventDTO {
  type: 'ball';
  seq: number;
  matchId: string;
  matchCycleId: string;
  innings: 1 | 2;
  over: number;
  ballInOver: number;
  runs: number;
  batterRuns: number;
  extras: number;
  extraType: ExtraType;
  isLegal: boolean;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  oversFormatted: string;
  striker: string;
  nonStriker: string;
  bowler: string;
  wicket: WicketInfo;
  commentary?: string;
  timestamp: string;
}

export interface CommentaryUpdateDTO {
  type: 'commentary_update';
  seq: number;
  matchId: string;
  commentary: string;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export const PREDICTION_BUCKETS: PredictionBucket[] = ['0-5', '6-10', '11+'];

/**
 * Formats integer legal balls into cricket overs notation (e.g. 76 -> "12.4").
 * Never uses floating-point arithmetic internally.
 */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const remainingBalls = safeBalls % 6;
  return `${completedOvers}.${remainingBalls}`;
}

/**
 * Returns the 1-indexed over number currently in progress or upcoming.
 * E.g. 0 legal balls -> over 1; 6 legal balls -> over 2.
 */
export function getCurrentOverNumber(legalBalls: number): number {
  return Math.floor(Math.max(0, legalBalls) / 6) + 1;
}

/**
 * Maps total runs in an over to its prediction bucket.
 */
export function getRunsBucket(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Scores a prediction against the actual bucket:
 * - Exact match: 10 points
 * - Adjacent bucket: 3 points
 * - Non-adjacent: 0 points
 */
export function scorePrediction(predicted: PredictionBucket, actual: PredictionBucket): number {
  if (predicted === actual) return 10;
  const order: Record<PredictionBucket, number> = { '0-5': 0, '6-10': 1, '11+': 2 };
  const diff = Math.abs(order[predicted] - order[actual]);
  return diff === 1 ? 3 : 0;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}
