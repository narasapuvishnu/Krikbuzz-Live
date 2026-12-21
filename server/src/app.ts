import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { apiLimiter } from './middleware/rateLimit';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/authRoutes';
import matchRoutes from './routes/matchRoutes';
import adminRoutes from './routes/adminRoutes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL.split(',').map((s) => s.trim().replace(/\/+$/, '')),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', apiLimiter);

  app.get('/', (_req, res) => {
    res.json({
      service: 'Krikbuzz Live API',
      status: 'ok',
      health: '/api/health',
      matches: '/api/matches',
      ws: '/ws?matchId=demo',
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/matches', matchRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(errorHandler);
  return app;
}
