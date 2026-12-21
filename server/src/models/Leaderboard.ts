import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ILeaderboard extends Document {
  matchId: string;
  userId: Types.ObjectId;
  username: string;
  points: number;
  totalPredictions: number;
  correctPredictions: number;
  accuracy: number;
  updatedAt: Date;
}

const leaderboardSchema = new Schema<ILeaderboard>(
  {
    matchId: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    points: { type: Number, default: 0 },
    totalPredictions: { type: Number, default: 0 },
    correctPredictions: { type: Number, default: 0 },
    accuracy: { type: Number, default: 0 },
  },
  { timestamps: true }
);

leaderboardSchema.index({ matchId: 1, userId: 1 }, { unique: true });
leaderboardSchema.index({ matchId: 1, points: -1, accuracy: -1 });

export const Leaderboard = mongoose.model<ILeaderboard>('Leaderboard', leaderboardSchema);
