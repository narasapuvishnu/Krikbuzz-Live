import http from 'http';
import { URL } from 'url';
import WebSocket, { WebSocketServer } from 'ws';
import { Ball } from '../models/Ball';
import { Match } from '../models/Match';
import { getRedisPub, getRedisSub, isRedisEnabled } from '../config/redis';

interface ClientState {
  ws: WebSocket;
  matchId: string;
  mode: 'replay' | 'live';
  lastSentSeq: number;
  buffer: Array<{ seq: number; payload: string }>;
  isAlive: boolean;
}

const MAX_BUFFERED_AMOUNT = 1024 * 1024; // 1 MB backpressure limit

class WebSocketHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<ClientState>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private subscribedChannels = new Set<string>();

  init(server: http.Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.clients.delete(client);
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }, 30_000);

    this.setupRedisSubscriber();
    console.log('[WS] WebSocket hub initialized at /ws');
  }

  private setupRedisSubscriber(): void {
    const sub = getRedisSub();
    if (!sub) return;

    sub.on('message', (channel, message) => {
      if (!channel.startsWith('match:events:')) return;
      const matchId = channel.replace('match:events:', '');
      try {
        const parsed = JSON.parse(message) as { type?: string; seq?: number };
        this.deliverLocal(matchId, message, parsed.seq);
      } catch {
        this.deliverLocal(matchId, message);
      }
    });
  }

  private ensureRedisSubscription(matchId: string): void {
    const sub = getRedisSub();
    if (!sub || !isRedisEnabled()) return;
    const channel = `match:events:${matchId}`;
    if (!this.subscribedChannels.has(channel)) {
      this.subscribedChannels.add(channel);
      void sub.subscribe(channel);
    }
  }

  private async handleConnection(ws: WebSocket, req: http.IncomingMessage): Promise<void> {
    try {
      const reqUrl = new URL(req.url || '/ws', 'http://localhost');
      const matchId = reqUrl.searchParams.get('matchId') || 'demo';
      const sinceParam = reqUrl.searchParams.get('since');
      const since = sinceParam !== null ? Math.max(0, parseInt(sinceParam, 10) || 0) : null;

      this.ensureRedisSubscription(matchId);

      const state: ClientState = {
        ws,
        matchId,
        mode: since !== null ? 'replay' : 'live',
        lastSentSeq: since ?? 0,
        buffer: [],
        isAlive: true,
      };

      this.clients.add(state);

      ws.on('pong', () => {
        state.isAlive = true;
      });

      ws.on('close', () => {
        this.clients.delete(state);
      });

      ws.on('error', () => {
        this.clients.delete(state);
      });

      if (since !== null) {
        await this.performReplay(state, since);
      }
    } catch (err) {
      console.error('[WS] Connection error:', err);
      ws.close(1011, 'Internal server error');
    }
  }

  private async performReplay(state: ClientState, since: number): Promise<void> {
    const match = await Match.findOne({ matchId: state.matchId }).lean();
    const watermark = match?.latestSeq ?? 0;

    if (watermark > since) {
      const missedBalls = await Ball.find({
        matchId: state.matchId,
        seq: { $gt: since, $lte: watermark },
      })
        .sort({ seq: 1 })
        .lean();

      for (const ball of missedBalls) {
        if (state.ws.readyState !== WebSocket.OPEN) return;
        const payload = JSON.stringify({
          type: 'ball',
          seq: ball.seq,
          matchId: ball.matchId,
          matchCycleId: ball.matchCycleId,
          innings: ball.innings,
          over: ball.over,
          ballInOver: ball.ballInOver,
          runs: ball.totalRuns,
          batterRuns: ball.batterRuns,
          extras: ball.extras,
          extraType: ball.extraType,
          isLegal: ball.isLegal,
          totalRuns: ball.scoreSnapshot.runs,
          wickets: ball.scoreSnapshot.wickets,
          legalBalls: ball.scoreSnapshot.legalBalls,
          oversFormatted: ball.scoreSnapshot.oversFormatted,
          striker: ball.striker,
          nonStriker: ball.nonStriker,
          bowler: ball.bowler,
          wicket: ball.wicket,
          commentary: ball.commentary,
          timestamp: ball.timestamp.toISOString(),
        });
        this.sendSafe(state, payload, ball.seq);
      }
    }

    // Flush buffered live events that arrived during replay
    state.buffer.sort((a, b) => a.seq - b.seq);
    for (const item of state.buffer) {
      if (item.seq > state.lastSentSeq) {
        this.sendSafe(state, item.payload, item.seq);
      }
    }
    state.buffer = [];
    state.mode = 'live';
  }

  private sendSafe(state: ClientState, payload: string, seq?: number): void {
    if (state.ws.readyState !== WebSocket.OPEN) return;
    if (state.ws.bufferedAmount > MAX_BUFFERED_AMOUNT) {
      return; // Backpressure protection
    }
    if (seq !== undefined && seq <= state.lastSentSeq) {
      return; // Prevent duplicates
    }
    state.ws.send(payload);
    if (seq !== undefined) {
      state.lastSentSeq = seq;
    }
  }

  private deliverLocal(matchId: string, payload: string, seq?: number): void {
    for (const client of this.clients) {
      if (client.matchId !== matchId) continue;
      if (client.mode === 'replay' && seq !== undefined) {
        client.buffer.push({ seq, payload });
      } else {
        this.sendSafe(client, payload, seq);
      }
    }
  }

  broadcast(matchId: string, data: Record<string, unknown>): void {
    const payload = JSON.stringify(data);
    const seq = data.type === 'ball' && typeof data.seq === 'number' ? data.seq : undefined;

    const pub = getRedisPub();
    if (pub && isRedisEnabled()) {
      void pub.publish(`match:events:${matchId}`, payload);
    } else {
      this.deliverLocal(matchId, payload, seq);
    }
  }

  getConnectedCount(matchId?: string): number {
    if (!matchId) return this.clients.size;
    let count = 0;
    for (const c of this.clients) {
      if (c.matchId === matchId) count++;
    }
    return count;
  }

  close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of this.clients) {
      client.ws.close(1001, 'Server shutting down');
    }
    this.clients.clear();
    this.wss?.close();
  }
}

export const wsHub = new WebSocketHub();
