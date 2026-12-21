import { Router, Response } from 'express';
import { requireAuth, requireAdmin, AuthenticatedRequest } from '../middleware/auth';
import { cricketSimulator } from '../simulator/cricketEngine';
import { wsHub } from '../websocket/wsHub';
import { ChatMessage } from '../models/ChatMessage';
import { Ball } from '../models/Ball';
import { Match } from '../models/Match';
import { getAIStatus } from '../ai/aiProvider';
import { isRedisEnabled } from '../config/redis';
import { env } from '../config/env';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/status', async (_req: AuthenticatedRequest, res: Response) => {
  const [match, approvedCount, rejectedCount, recentBalls] = await Promise.all([
    Match.findOne({ matchId: env.DEMO_MATCH_ID }).lean(),
    ChatMessage.countDocuments({ moderationStatus: 'approved' }),
    ChatMessage.countDocuments({ moderationStatus: 'rejected' }),
    Ball.find({ matchId: env.DEMO_MATCH_ID }).sort({ seq: -1 }).limit(10).lean(),
  ]);

  res.json({
    simulator: cricketSimulator.getStatus(),
    wsClients: wsHub.getConnectedCount(),
    redisEnabled: isRedisEnabled(),
    ai: getAIStatus(),
    moderation: { approved: approvedCount, rejected: rejectedCount },
    match,
    recentBalls,
  });
});

router.post('/simulator/pause', (_req: AuthenticatedRequest, res: Response) => {
  cricketSimulator.pause();
  res.json({ simulator: cricketSimulator.getStatus() });
});

router.post('/simulator/resume', (_req: AuthenticatedRequest, res: Response) => {
  cricketSimulator.resume();
  res.json({ simulator: cricketSimulator.getStatus() });
});

export default router;
