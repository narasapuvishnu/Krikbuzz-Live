import { Types } from 'mongoose';
import { PredictionBucket, getCurrentOverNumber, getRunsBucket, scorePrediction } from '@krikbuzz/shared';
import { Match } from '../models/Match';
import { Ball } from '../models/Ball';
import { Prediction } from '../models/Prediction';
import { Leaderboard } from '../models/Leaderboard';
import { wsHub } from '../websocket/wsHub';

export async function submitPrediction(
  userId: string,
  username: string,
  matchId: string,
  innings: 1 | 2,
  over: number,
  bucket: PredictionBucket
) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    const err = new Error('Match not found') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  if (match.status === 'completed') {
    const err = new Error('Match is already completed') as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  if (innings !== match.currentInnings) {
    const err = new Error(`Predictions are only open for current innings (${match.currentInnings})`) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const currentOver = getCurrentOverNumber(match.legalBalls);
  // Lock as soon as the first delivery (even illegal) of the target over occurs
  const firstBallExists = await Ball.exists({
    matchId,
    matchCycleId: match.matchCycleId,
    innings,
    over,
  });

  if (firstBallExists || over < currentOver || over > currentOver + 1) {
    const err = new Error(`Predictions for over ${over} are locked`) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const prediction = await Prediction.create({
    userId: new Types.ObjectId(userId),
    username,
    matchId,
    matchCycleId: match.matchCycleId,
    innings,
    over,
    predictedBucket: bucket,
    status: 'pending',
  });

  return prediction;
}

export async function scoreCompletedOver(
  matchId: string,
  matchCycleId: string,
  innings: 1 | 2,
  over: number
): Promise<void> {
  const pending = await Prediction.find({
    matchId,
    matchCycleId,
    innings,
    over,
    status: 'pending',
  }).lean();

  if (pending.length === 0) return;

  const balls = await Ball.find({
    matchId,
    matchCycleId,
    innings,
    over,
  }).lean();

  const actualRuns = balls.reduce((sum, b) => sum + b.totalRuns, 0);
  const actualBucket = getRunsBucket(actualRuns);

  let anyScored = false;

  for (const pred of pending) {
    const points = scorePrediction(pred.predictedBucket, actualBucket);
    const updated = await Prediction.findOneAndUpdate(
      { _id: pred._id, status: 'pending' },
      {
        $set: {
          status: 'scored',
          actualBucket,
          actualRuns,
          points,
        },
      },
      { new: true }
    );

    if (!updated) continue;
    anyScored = true;

    const lb = await Leaderboard.findOneAndUpdate(
      { matchId, userId: pred.userId },
      {
        $setOnInsert: { username: pred.username },
        $inc: {
          points,
          totalPredictions: 1,
          correctPredictions: points === 10 ? 1 : 0,
        },
      },
      { upsert: true, new: true }
    );

    if (lb && lb.totalPredictions > 0) {
      lb.accuracy = Number(((lb.correctPredictions / lb.totalPredictions) * 100).toFixed(1));
      await lb.save();
    }
  }

  if (anyScored) {
    const topLeaderboard = await Leaderboard.find({ matchId })
      .sort({ points: -1, accuracy: -1 })
      .limit(50)
      .lean();

    wsHub.broadcast(matchId, {
      type: 'prediction_scored',
      matchId,
      innings,
      over,
      actualRuns,
      actualBucket,
    });

    wsHub.broadcast(matchId, {
      type: 'leaderboard_update',
      matchId,
      leaderboard: topLeaderboard,
    });
  }
}
