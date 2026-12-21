import mongoose, { Document, Schema } from 'mongoose';

export interface ITeamInfo {
  name: string;
  shortName: string;
  color: string;
  players: string[];
}

export interface IMatch extends Document {
  matchId: string;
  matchCycleId: string;
  title: string;
  format: string;
  teams: [ITeamInfo, ITeamInfo];
  battingTeamIndex: 0 | 1;
  bowlingTeamIndex: 0 | 1;
  currentInnings: 1 | 2;
  innings1Score: number;
  innings1Wickets: number;
  innings1LegalBalls: number;
  score: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  strikerIndex: number;
  nonStrikerIndex: number;
  nextBatterIndex: number;
  bowlerIndex: number;
  status: 'live' | 'innings_break' | 'completed';
  resultText: string;
  latestSeq: number;
  innings1Summary?: string;
  innings2Summary?: string;
  createdAt: Date;
  updatedAt: Date;
}

const teamSchema = new Schema<ITeamInfo>(
  {
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    color: { type: String, required: true },
    players: [{ type: String, required: true }],
  },
  { _id: false }
);

const matchSchema = new Schema<IMatch>(
  {
    matchId: { type: String, required: true, unique: true, index: true },
    matchCycleId: { type: String, required: true },
    title: { type: String, required: true },
    format: { type: String, default: 'T20' },
    teams: { type: [teamSchema], required: true },
    battingTeamIndex: { type: Number, enum: [0, 1], default: 0 },
    bowlingTeamIndex: { type: Number, enum: [0, 1], default: 1 },
    currentInnings: { type: Number, enum: [1, 2], default: 1 },
    innings1Score: { type: Number, default: 0 },
    innings1Wickets: { type: Number, default: 0 },
    innings1LegalBalls: { type: Number, default: 0 },
    score: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    target: { type: Number, default: null },
    strikerIndex: { type: Number, default: 0 },
    nonStrikerIndex: { type: Number, default: 1 },
    nextBatterIndex: { type: Number, default: 2 },
    bowlerIndex: { type: Number, default: 6 },
    status: { type: String, enum: ['live', 'innings_break', 'completed'], default: 'live' },
    resultText: { type: String, default: '' },
    latestSeq: { type: Number, default: 0 },
    innings1Summary: { type: String },
    innings2Summary: { type: String },
  },
  { timestamps: true }
);

export const Match = mongoose.model<IMatch>('Match', matchSchema);
