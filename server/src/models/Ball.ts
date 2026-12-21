import mongoose, { Document, Schema } from 'mongoose';
import { ExtraType, WicketKind } from '@krikbuzz/shared';

export interface IBall extends Document {
  matchId: string;
  matchCycleId: string;
  seq: number;
  innings: 1 | 2;
  over: number;
  ballInOver: number;
  striker: string;
  nonStriker: string;
  bowler: string;
  batterRuns: number;
  extras: number;
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  wicket: {
    isWicket: boolean;
    playerOut?: string;
    kind?: WicketKind;
    fielder?: string;
  };
  scoreSnapshot: {
    innings: 1 | 2;
    runs: number;
    wickets: number;
    legalBalls: number;
    oversFormatted: string;
    target: number | null;
  };
  commentary: string;
  timestamp: Date;
}

const ballSchema = new Schema<IBall>(
  {
    matchId: { type: String, required: true },
    matchCycleId: { type: String, required: true },
    seq: { type: Number, required: true },
    innings: { type: Number, enum: [1, 2], required: true },
    over: { type: Number, required: true },
    ballInOver: { type: Number, required: true },
    striker: { type: String, required: true },
    nonStriker: { type: String, required: true },
    bowler: { type: String, required: true },
    batterRuns: { type: Number, required: true, default: 0 },
    extras: { type: Number, required: true, default: 0 },
    totalRuns: { type: Number, required: true, default: 0 },
    extraType: { type: String, enum: ['none', 'wide', 'noball', 'bye', 'legbye'], default: 'none' },
    isLegal: { type: Boolean, required: true },
    wicket: {
      isWicket: { type: Boolean, required: true, default: false },
      playerOut: { type: String },
      kind: { type: String, enum: ['bowled', 'caught', 'lbw', 'runout', 'stumped'] },
      fielder: { type: String },
    },
    scoreSnapshot: {
      innings: { type: Number, enum: [1, 2], required: true },
      runs: { type: Number, required: true },
      wickets: { type: Number, required: true },
      legalBalls: { type: Number, required: true },
      oversFormatted: { type: String, required: true },
      target: { type: Number, default: null },
    },
    commentary: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, matchCycleId: 1, innings: 1, over: 1 });

export const Ball = mongoose.model<IBall>('Ball', ballSchema);
