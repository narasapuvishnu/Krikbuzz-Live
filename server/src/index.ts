import http from 'http';
import { env } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { initRedis, closeRedis } from './config/redis';
import { createApp } from './app';
import { wsHub } from './websocket/wsHub';
import { cricketSimulator } from './simulator/cricketEngine';
import { queueCommentaryJob } from './ai/commentaryService';
import { generateInningsSummary } from './ai/summaryService';
import { scoreCompletedOver } from './services/predictionService';
import { notifyWicket } from './services/pushService';

async function bootstrap() {
  await connectDB();
  await initRedis();

  const app = createApp();
  const server = http.createServer(app);

  wsHub.init(server);

  // Wire simulator hooks
  cricketSimulator.onBall((event, meta) => {
    queueCommentaryJob(event);

    if (meta.overCompleted || meta.inningsCompleted) {
      void scoreCompletedOver(event.matchId, meta.matchCycleId, event.innings, meta.completedOverNumber);
    }

    if (meta.inningsCompleted) {
      void generateInningsSummary(event.matchId, meta.completedInningsNumber);
    }

    if (event.wicket.isWicket && event.wicket.playerOut) {
      void notifyWicket(
        event.matchId,
        event.seq,
        event.wicket.playerOut,
        `${event.totalRuns}/${event.wickets}`
      );
    }
  });

  await cricketSimulator.start();

  server.listen(env.PORT, () => {
    console.log(`[Server] Krikbuzz Live listening on port ${env.PORT}`);
  });

  const shutdown = async () => {
    console.log('[Server] Shutting down gracefully...');
    cricketSimulator.stop();
    wsHub.close();
    server.close();
    await closeRedis();
    await disconnectDB();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
