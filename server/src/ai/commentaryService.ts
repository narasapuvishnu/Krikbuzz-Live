import { BallEventDTO } from '@krikbuzz/shared';
import { Ball } from '../models/Ball';
import { wsHub } from '../websocket/wsHub';
import { generateAIText, getAIStatus } from './aiProvider';

export function buildDeterministicCommentary(ball: BallEventDTO): string {
  const scoreStr = `${ball.totalRuns}/${ball.wickets}`;
  if (ball.wicket.isWicket) {
    return `Wicket! ${ball.striker} is dismissed (${ball.wicket.kind || 'out'}) off ${ball.bowler}, score ${scoreStr}.`;
  }
  if (ball.extraType === 'wide') {
    return `${ball.bowler} bowls a wide, taking the score to ${scoreStr}.`;
  }
  if (ball.extraType === 'noball') {
    return `No-ball from ${ball.bowler}, ${ball.runs} run(s) added, score ${scoreStr}.`;
  }
  if (ball.batterRuns === 6) {
    return `${ball.striker} sends ${ball.bowler}'s delivery for six, taking the score to ${scoreStr}.`;
  }
  if (ball.batterRuns === 4) {
    return `${ball.striker} hits ${ball.bowler} for a boundary four, score ${scoreStr}.`;
  }
  if (ball.runs === 0) {
    return `Dot ball by ${ball.bowler} to ${ball.striker}, score remains ${scoreStr}.`;
  }
  return `${ball.striker} takes ${ball.runs} run${ball.runs === 1 ? '' : 's'} off ${ball.bowler}, score ${scoreStr}.`;
}

export function queueCommentaryJob(ball: BallEventDTO): void {
  setImmediate(() => {
    void processCommentary(ball);
  });
}

async function processCommentary(ball: BallEventDTO): Promise<void> {
  let commentary = buildDeterministicCommentary(ball);

  if (getAIStatus().configured) {
    const systemPrompt =
      'You are a concise cricket commentator. Generate EXACTLY ONE short commentary sentence using ONLY the provided JSON facts. Never invent shot directions, fielding positions, crowd reactions, bowling speeds, or player names not in the JSON.';
    const payload = {
      batter: ball.striker,
      bowler: ball.bowler,
      runs: ball.runs,
      isWicket: ball.wicket.isWicket,
      extraType: ball.extraType,
      teamScore: ball.totalRuns,
      wickets: ball.wickets,
      overs: ball.oversFormatted,
    };
    const aiLine = await generateAIText(systemPrompt, JSON.stringify(payload), 4000);
    if (aiLine && aiLine.length > 10 && aiLine.length < 240) {
      commentary = aiLine.replace(/\n/g, ' ').trim();
    }
  }

  await Ball.updateOne({ matchId: ball.matchId, seq: ball.seq }, { $set: { commentary } });

  wsHub.broadcast(ball.matchId, {
    type: 'commentary_update',
    seq: ball.seq,
    matchId: ball.matchId,
    commentary,
  });
}
