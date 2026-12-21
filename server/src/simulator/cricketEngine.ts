import crypto from 'crypto';
import {
  BallEventDTO,
  ExtraType,
  WicketKind,
  formatOvers,
  getCurrentOverNumber,
} from '@krikbuzz/shared';
import { Match, IMatch, ITeamInfo } from '../models/Match';
import { Ball } from '../models/Ball';
import { env } from '../config/env';
import { getRedisCmd, isRedisEnabled } from '../config/redis';
import { wsHub } from '../websocket/wsHub';

export const DEMO_TEAMS: [ITeamInfo, ITeamInfo] = [
  {
    name: 'Emerald Titans',
    shortName: 'EMT',
    color: '#10b981',
    players: [
      'Arjun Verma',
      'Kabir Sharma',
      'Rohan Nair',
      'Vikram Patel',
      'Siddharth Rao',
      'Aarav Mehta',
      'Devansh Joshi',
      'Pranav Iyer',
      'Karan Malhotra',
      'Nikhil Kapoor',
      'Ishaan Kulkarni',
    ],
  },
  {
    name: 'Midnight Strikers',
    shortName: 'MDS',
    color: '#0f172a',
    players: [
      'Yashwant Singh',
      'Aditya Menon',
      'Rahul Deshmukh',
      'Harshvardhan Reddy',
      'Manish Tiwari',
      'Varun Khanna',
      'Tarun Bhatia',
      'Surya Prakash',
      'Deepak Choudhary',
      'Gaurav Saxena',
      'Mohit Bansal',
    ],
  },
];

export interface DeliveryOutcome {
  batterRuns: number;
  extras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketKind?: WicketKind;
}

export function generateRandomDelivery(): DeliveryOutcome {
  const roll = Math.random();
  if (roll < 0.30) return { batterRuns: 0, extras: 0, extraType: 'none', isLegal: true, isWicket: false };
  if (roll < 0.62) return { batterRuns: 1, extras: 0, extraType: 'none', isLegal: true, isWicket: false };
  if (roll < 0.74) return { batterRuns: 2, extras: 0, extraType: 'none', isLegal: true, isWicket: false };
  if (roll < 0.76) return { batterRuns: 3, extras: 0, extraType: 'none', isLegal: true, isWicket: false };
  if (roll < 0.87) return { batterRuns: 4, extras: 0, extraType: 'none', isLegal: true, isWicket: false };
  if (roll < 0.92) return { batterRuns: 6, extras: 0, extraType: 'none', isLegal: true, isWicket: false };
  if (roll < 0.955) {
    const kinds: WicketKind[] = ['bowled', 'caught', 'lbw', 'runout', 'stumped'];
    const wicketKind = kinds[Math.floor(Math.random() * kinds.length)];
    return { batterRuns: 0, extras: 0, extraType: 'none', isLegal: true, isWicket: true, wicketKind };
  }
  if (roll < 0.975) return { batterRuns: 0, extras: 1, extraType: 'wide', isLegal: false, isWicket: false };
  if (roll < 0.988) return { batterRuns: 0, extras: 1, extraType: 'noball', isLegal: false, isWicket: false };
  if (roll < 0.994) return { batterRuns: 0, extras: 1, extraType: 'bye', isLegal: true, isWicket: false };
  return { batterRuns: 0, extras: 1, extraType: 'legbye', isLegal: true, isWicket: false };
}

export type SimulatorHook = (event: BallEventDTO, meta: {
  overCompleted: boolean;
  completedOverNumber: number;
  inningsCompleted: boolean;
  completedInningsNumber: 1 | 2;
  matchCompleted: boolean;
  matchCycleId: string;
}) => void;

class CricketSimulator {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private paused = false;
  private instanceId = crypto.randomUUID();
  private hooks: SimulatorHook[] = [];
  private isTicking = false;

  onBall(hook: SimulatorHook): void {
    this.hooks.push(hook);
  }

  async ensureDemoMatch(): Promise<IMatch> {
    const matchId = env.DEMO_MATCH_ID;
    let match = await Match.findOne({ matchId });
    if (!match) {
      match = await Match.create({
        matchId,
        matchCycleId: `cycle-1-${Date.now()}`,
        title: 'Emerald Titans vs Midnight Strikers',
        format: 'T20',
        teams: DEMO_TEAMS,
        battingTeamIndex: 0,
        bowlingTeamIndex: 1,
        currentInnings: 1,
        score: 0,
        wickets: 0,
        legalBalls: 0,
        target: null,
        strikerIndex: 0,
        nonStrikerIndex: 1,
        nextBatterIndex: 2,
        bowlerIndex: 6,
        status: 'live',
        resultText: '',
        latestSeq: 0,
      });
      console.log(`[Simulator] Initialized demo match (${matchId})`);
    }
    return match;
  }

  async start(): Promise<void> {
    await this.ensureDemoMatch();
    if (this.running) return;
    this.running = true;
    this.paused = false;

    this.timer = setInterval(() => {
      if (!this.paused) {
        void this.tick();
      }
    }, env.SIMULATOR_INTERVAL_MS);

    console.log(`[Simulator] Started (interval=${env.SIMULATOR_INTERVAL_MS}ms)`);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    console.log('[Simulator] Stopped');
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  getStatus() {
    return {
      running: this.running,
      paused: this.paused,
      intervalMs: env.SIMULATOR_INTERVAL_MS,
      instanceId: this.instanceId,
    };
  }

  private async acquireLeaderLock(): Promise<boolean> {
    const redis = getRedisCmd();
    if (!redis || !isRedisEnabled()) return true;
    try {
      const key = `lock:simulator:${env.DEMO_MATCH_ID}`;
      const ttl = Math.max(1500, Math.floor(env.SIMULATOR_INTERVAL_MS * 1.5));
      const res = await redis.set(key, this.instanceId, 'PX', ttl, 'NX');
      if (res === 'OK') return true;
      const current = await redis.get(key);
      if (current === this.instanceId) {
        await redis.pexpire(key, ttl);
        return true;
      }
      return false;
    } catch {
      return true;
    }
  }

  private async tick(): Promise<void> {
    if (this.isTicking) return;
    this.isTicking = true;
    try {
      const isLeader = await this.acquireLeaderLock();
      if (!isLeader) return;
      await this.simulateOnce(env.DEMO_MATCH_ID);
    } catch (err) {
      console.error('[Simulator] Tick error:', err);
    } finally {
      this.isTicking = false;
    }
  }

  async simulateOnce(matchId: string = env.DEMO_MATCH_ID): Promise<BallEventDTO> {
    const match = await Match.findOne({ matchId });
    if (!match) {
      throw new Error(`Match ${matchId} not found`);
    }

    // If match was completed, start a fresh cycle while preserving latestSeq
    if (match.status === 'completed') {
      match.matchCycleId = `cycle-${match.latestSeq + 1}-${Date.now()}`;
      match.battingTeamIndex = 0;
      match.bowlingTeamIndex = 1;
      match.currentInnings = 1;
      match.innings1Score = 0;
      match.innings1Wickets = 0;
      match.innings1LegalBalls = 0;
      match.score = 0;
      match.wickets = 0;
      match.legalBalls = 0;
      match.target = null;
      match.strikerIndex = 0;
      match.nonStrikerIndex = 1;
      match.nextBatterIndex = 2;
      match.bowlerIndex = 6;
      match.status = 'live';
      match.resultText = '';
      match.innings1Summary = undefined;
      match.innings2Summary = undefined;
    }

    const battingTeam = match.teams[match.battingTeamIndex];
    const bowlingTeam = match.teams[match.bowlingTeamIndex];
    const striker = battingTeam.players[match.strikerIndex] || battingTeam.players[0];
    const nonStriker = battingTeam.players[match.nonStrikerIndex] || battingTeam.players[1];
    const bowler = bowlingTeam.players[match.bowlerIndex] || bowlingTeam.players[6];

    const outcome = generateRandomDelivery();
    const totalRunsOnBall = outcome.batterRuns + outcome.extras;
    const currentOver = getCurrentOverNumber(match.legalBalls);

    match.score += totalRunsOnBall;
    if (outcome.isLegal) {
      match.legalBalls += 1;
    }
    const ballInOver = outcome.isLegal ? ((match.legalBalls - 1) % 6) + 1 : (match.legalBalls % 6) + 1;

    let playerOut: string | undefined;
    let fielder: string | undefined;
    if (outcome.isWicket) {
      match.wickets += 1;
      playerOut = striker;
      if (outcome.wicketKind === 'caught' || outcome.wicketKind === 'runout' || outcome.wicketKind === 'stumped') {
        fielder = bowlingTeam.players[Math.floor(Math.random() * bowlingTeam.players.length)];
      }
    }

    match.latestSeq += 1;
    const seq = match.latestSeq;
    const oversFormatted = formatOvers(match.legalBalls);
    const cycleId = match.matchCycleId;
    const innings = match.currentInnings;

    const ballDoc = await Ball.create({
      matchId: match.matchId,
      matchCycleId: cycleId,
      seq,
      innings,
      over: currentOver,
      ballInOver,
      striker,
      nonStriker,
      bowler,
      batterRuns: outcome.batterRuns,
      extras: outcome.extras,
      totalRuns: totalRunsOnBall,
      extraType: outcome.extraType,
      isLegal: outcome.isLegal,
      wicket: {
        isWicket: outcome.isWicket,
        playerOut,
        kind: outcome.wicketKind,
        fielder,
      },
      scoreSnapshot: {
        innings,
        runs: match.score,
        wickets: match.wickets,
        legalBalls: match.legalBalls,
        oversFormatted,
        target: match.target,
      },
      commentary: '',
      timestamp: new Date(),
    });

    // Handle batter replacement on wicket
    if (outcome.isWicket && match.wickets < 10 && match.nextBatterIndex < battingTeam.players.length) {
      match.strikerIndex = match.nextBatterIndex;
      match.nextBatterIndex += 1;
    }

    // Rotate strike on odd batter runs (or bye/legbye odd runs)
    const runningRuns = outcome.extraType === 'wide' || outcome.extraType === 'noball' ? outcome.batterRuns : totalRunsOnBall;
    if (runningRuns % 2 === 1 && !outcome.isWicket) {
      const temp = match.strikerIndex;
      match.strikerIndex = match.nonStrikerIndex;
      match.nonStrikerIndex = temp;
    }

    const overCompleted = outcome.isLegal && match.legalBalls % 6 === 0;
    if (overCompleted) {
      const temp = match.strikerIndex;
      match.strikerIndex = match.nonStrikerIndex;
      match.nonStrikerIndex = temp;
      // Rotate bowler among players 6..10
      match.bowlerIndex = 6 + ((match.bowlerIndex - 6 + 1) % 5);
    }

    // Check innings / match completion
    let inningsCompleted = false;
    let matchCompleted = false;
    const completedInningsNumber = innings;

    if (innings === 1 && (match.wickets >= 10 || match.legalBalls >= 120)) {
      inningsCompleted = true;
      match.innings1Score = match.score;
      match.innings1Wickets = match.wickets;
      match.innings1LegalBalls = match.legalBalls;
      match.target = match.score + 1;
      match.currentInnings = 2;
      match.battingTeamIndex = 1;
      match.bowlingTeamIndex = 0;
      match.score = 0;
      match.wickets = 0;
      match.legalBalls = 0;
      match.strikerIndex = 0;
      match.nonStrikerIndex = 1;
      match.nextBatterIndex = 2;
      match.bowlerIndex = 6;
    } else if (innings === 2) {
      const targetReached = match.target !== null && match.score >= match.target;
      const allOutOrOversDone = match.wickets >= 10 || match.legalBalls >= 120;
      if (targetReached || allOutOrOversDone) {
        inningsCompleted = true;
        matchCompleted = true;
        match.status = 'completed';
        if (targetReached) {
          const wicketsLeft = 10 - match.wickets;
          match.resultText = `${battingTeam.name} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
        } else if (match.target !== null && match.score === match.target - 1) {
          match.resultText = 'Match Tied';
        } else {
          const runsMargin = (match.target ?? 1) - 1 - match.score;
          match.resultText = `${bowlingTeam.name} won by ${runsMargin} run${runsMargin === 1 ? '' : 's'}`;
        }
      }
    }

    await match.save();

    const event: BallEventDTO = {
      type: 'ball',
      seq,
      matchId: match.matchId,
      matchCycleId: cycleId,
      innings,
      over: currentOver,
      ballInOver,
      runs: totalRunsOnBall,
      batterRuns: outcome.batterRuns,
      extras: outcome.extras,
      extraType: outcome.extraType,
      isLegal: outcome.isLegal,
      totalRuns: ballDoc.scoreSnapshot.runs,
      wickets: ballDoc.scoreSnapshot.wickets,
      legalBalls: ballDoc.scoreSnapshot.legalBalls,
      oversFormatted,
      striker,
      nonStriker,
      bowler,
      wicket: {
        isWicket: outcome.isWicket,
        playerOut,
        kind: outcome.wicketKind,
        fielder,
      },
      timestamp: ballDoc.timestamp.toISOString(),
    };

    // Persist-first, broadcast-immediately
    wsHub.broadcast(match.matchId, event as unknown as Record<string, unknown>);

    for (const hook of this.hooks) {
      try {
        hook(event, {
          overCompleted,
          completedOverNumber: currentOver,
          inningsCompleted,
          completedInningsNumber,
          matchCompleted,
          matchCycleId: cycleId,
        });
      } catch (err) {
        console.error('[Simulator] Hook error:', err);
      }
    }

    return event;
  }
}

export const cricketSimulator = new CricketSimulator();
