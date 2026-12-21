import mongoose, { Document, Schema, Types } from 'mongoose';
import { PredictionBucket } from '@krikbuzz/shared';

export interface IPrediction extends Document {
  userId: Types.ObjectId;
  username: string;
  matchId: string;
  matchCycleId: string;
  innings: 1 | 2;
  over: number;
  predictedBucket: PredictionBucket;
  actualBucket?: PredictionBucket;
  actualRuns?: number;
  points: number;
  status: 'pending' | 'scored';
  createdAt: Date;
  updatedAt: Date;
}

const predictionSchema = new Schema<IPrediction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    matchId: { type: String, required: true },
    matchCycleId: { type: String, required: true },
    innings: { type: Number, enum: [1, 2], required: true },
    over: { type: Number, required: true, min: 1, max: 20 },
    predictedBucket: { type: String, enum: ['0-5', '6-10', '11+'], required: true },
    actualBucket: { type: String, enum: ['0-5', '6-10', '11+'] },
    actualRuns: { type: Number },
    points: { type: Number, default: 0 },
    status: { type: String, enum: ['pending', 'scored'], default: 'pending' },
  },
  { timestamps: true }
);

predictionSchema.index(
  { userId: 1, matchId: 1, matchCycleId: 1, innings: 1, over: 1 },
  { unique: true }
);
predictionSchema.index({ matchId: 1, matchCycleId: 1, innings: 1, over: 1, status: 1 });

export const Prediction = mongoose.model<IPrediction>('Prediction', predictionSchema);
