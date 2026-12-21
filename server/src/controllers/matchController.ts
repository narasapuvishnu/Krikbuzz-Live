import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { formatOvers, calculateRunRate, getCurrentOverNumber } from '@krikbuzz/shared';
import { Match } from '../models/Match';
import { Ball } from '../models/Ball';
import { Prediction } from '../models/Prediction';
import { Leaderboard } from '../models/Leaderboard';
import { ChatMessage } from '../models/ChatMessage';
import { PushSubscription } from '../models/PushSubscription';
import { AuthenticatedRequest } from '../middleware/auth';
import { checkChatRateLimit } from '../middleware/rateLimit';
import { submitPrediction } from '../services/predictionService';
import { buildScorecard } from '../services/scorecardService';
import { moderateMessage, sanitizeChatText } from '../ai/moderationService';
import { answerMatchQuestion } from '../ai/askMatchService';
import { cricketSimulator } from '../simulator/cricketEngine';
import { wsHub } from '../websocket/wsHub';

const predictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(500, 'Message too long'),
});

const askSchema = z.object({
  question: z.string().trim().min(2, 'Question is too short').max(300, 'Question is too long'),
});

export async function getMatches(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const matches = await Match.find().lean();
    const formatted = matches.map((m) => ({
      ...m,
      oversFormatted: formatOvers(m.legalBalls),
      currentRunRate: calculateRunRate(m.score, m.legalBalls),
      upcomingOver: getCurrentOverNumber(m.legalBalls),
    }));
    res.json({ matches: formatted });
  } catch (err) {
    next(err);
  }
}

export async function getMatchById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    res.json({
      match: {
        ...match,
        oversFormatted: formatOvers(match.legalBalls),
        currentRunRate: calculateRunRate(match.score, match.legalBalls),
        upcomingOver: getCurrentOverNumber(match.legalBalls),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMatchBalls(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const since = Math.max(0, parseInt(String(req.query.since ?? '0'), 10) || 0);
    const balls = await Ball.find({
      matchId: req.params.id,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .limit(500)
      .lean();

    res.json({ balls });
  } catch (err) {
    next(err);
  }
}

export async function getScorecard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const scorecard = await buildScorecard(String(req.params.id));
    if (!scorecard) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    res.json({ scorecard });
  } catch (err) {
    next(err);
  }
}

export async function createPrediction(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const data = predictionSchema.parse(req.body);
    const prediction = await submitPrediction(
      req.user.userId,
      req.user.name,
      String(req.params.id),
      data.innings,
      data.over,
      data.bucket
    );
    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
}

export async function getMyPredictions(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const predictions = await Prediction.find({
      matchId: req.params.id,
      userId: req.user.userId,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ predictions });
  } catch (err) {
    next(err);
  }
}

export async function getLeaderboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const leaderboard = await Leaderboard.find({ matchId: req.params.id })
      .sort({ points: -1, accuracy: -1 })
      .limit(50)
      .lean();
    res.json({ leaderboard });
  } catch (err) {
    next(err);
  }
}

export async function getChatMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const messages = await ChatMessage.find({
      matchId: req.params.id,
      moderationStatus: 'approved',
    })
      .sort({ timestamp: -1 })
      .limit(50)
      .lean();
    res.json({ messages: messages.reverse() });
  } catch (err) {
    next(err);
  }
}

export async function postChatMessage(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const rate = await checkChatRateLimit(req.user.userId);
    if (!rate.allowed) {
      res.status(429).json({
        error: 'Rate limit exceeded: maximum 5 messages per 10 seconds',
        retryAfterMs: rate.retryAfterMs,
      });
      return;
    }

    const { text } = chatSchema.parse(req.body);
    const sanitized = sanitizeChatText(text);
    const modResult = await moderateMessage(sanitized);

    if (!modResult.allowed) {
      await ChatMessage.create({
        matchId: req.params.id,
        userId: req.user.userId,
        username: req.user.name,
        text: sanitized,
        moderationStatus: 'rejected',
        moderationReason: modResult.reason,
      });
      res.status(422).json({
        allowed: false,
        reason: modResult.reason,
        error: `Message rejected: ${modResult.reason}`,
      });
      return;
    }

    const msg = await ChatMessage.create({
      matchId: req.params.id,
      userId: req.user.userId,
      username: req.user.name,
      text: sanitized,
      moderationStatus: 'approved',
    });

    const payload = {
      type: 'chat_message',
      matchId: req.params.id,
      message: {
        _id: msg._id.toString(),
        username: msg.username,
        text: msg.text,
        timestamp: msg.timestamp.toISOString(),
      },
    };
    wsHub.broadcast(String(req.params.id), payload);

    res.status(201).json({ message: payload.message });
  } catch (err) {
    next(err);
  }
}

export async function askMatch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { question } = askSchema.parse(req.body);
    const result = await answerMatchQuestion(String(req.params.id), question);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function manualSimulate(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const event = await cricketSimulator.simulateOnce(String(req.params.id));
    res.json({ ball: event });
  } catch (err) {
    next(err);
  }
}

export async function subscribePush(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = z
      .object({
        endpoint: z.string().url(),
        keys: z.object({ p256dh: z.string(), auth: z.string() }),
      })
      .parse(req.body);

    await PushSubscription.findOneAndUpdate(
      { endpoint: body.endpoint },
      { userId: req.user?.userId, endpoint: body.endpoint, keys: body.keys },
      { upsert: true }
    );
    res.status(201).json({ subscribed: true });
  } catch (err) {
    next(err);
  }
}
