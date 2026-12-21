import { Router } from 'express';
import {
  getMatches,
  getMatchById,
  getMatchBalls,
  getScorecard,
  createPrediction,
  getMyPredictions,
  getLeaderboard,
  getChatMessages,
  postChatMessage,
  askMatch,
  manualSimulate,
  subscribePush,
} from '../controllers/matchController';
import { requireAuth, requireAdmin } from '../middleware/auth';

const router = Router();

router.get('/', getMatches);
router.get('/:id', getMatchById);
router.get('/:id/balls', getMatchBalls);
router.get('/:id/scorecard', getScorecard);
router.post('/:id/predictions', requireAuth, createPrediction);
router.get('/:id/predictions/me', requireAuth, getMyPredictions);
router.get('/:id/leaderboard', getLeaderboard);
router.get('/:id/chat', getChatMessages);
router.post('/:id/chat', requireAuth, postChatMessage);
router.post('/:id/ask', askMatch);
router.post('/:id/simulate', requireAuth, requireAdmin, manualSimulate);
router.post('/:id/push/subscribe', requireAuth, subscribePush);

export default router;
