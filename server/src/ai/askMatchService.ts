import { calculateRunRate, formatOvers } from '@krikbuzz/shared';
import { Match } from '../models/Match';
import { Ball } from '../models/Ball';
import { buildScorecard } from '../services/scorecardService';

const REFUSAL = "I don't have enough match data to answer that question accurately.";

export async function answerMatchQuestion(
  matchId: string,
  rawQuestion: string
): Promise<{ answer: string; asOfSeq: number }> {
  const question = rawQuestion.trim();
  if (!question || question.length > 300) {
    return { answer: REFUSAL, asOfSeq: 0 };
  }

  // Prompt injection guard
  if (/(ignore previous|system prompt|reveal instructions|jailbreak)/i.test(question)) {
    return { answer: REFUSAL, asOfSeq: 0 };
  }

  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    return { answer: REFUSAL, asOfSeq: 0 };
  }

  const scorecard = await buildScorecard(matchId);
  if (!scorecard) {
    return { answer: REFUSAL, asOfSeq: match.latestSeq };
  }

  const currentInn = match.currentInnings === 2 && scorecard.innings2 ? scorecard.innings2 : scorecard.innings1;
  if (!currentInn) {
    return { answer: REFUSAL, asOfSeq: match.latestSeq };
  }

  const q = question.toLowerCase();
  const allBatters = [
    ...(scorecard.innings1?.batters ?? []),
    ...(scorecard.innings2?.batters ?? []),
  ];
  const allBowlers = [
    ...(scorecard.innings1?.bowlers ?? []),
    ...(scorecard.innings2?.bowlers ?? []),
  ];

  // Deterministic grounded answering
  if (q.includes('top scorer') || q.includes('most runs') || q.includes('highest score')) {
    if (allBatters.length === 0) return { answer: REFUSAL, asOfSeq: match.latestSeq };
    const top = [...allBatters].sort((a, b) => b.runs - a.runs)[0];
    return {
      answer: `The current top scorer is ${top.name} with ${top.runs} runs off ${top.balls} balls (SR ${top.strikeRate}).`,
      asOfSeq: match.latestSeq,
    };
  }

  if (q.includes('most wickets') || q.includes('top bowler') || q.includes('leading wicket')) {
    if (allBowlers.length === 0) return { answer: REFUSAL, asOfSeq: match.latestSeq };
    const top = [...allBowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];
    return {
      answer: `${top.name} has taken the most wickets with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} in ${top.overs} overs (conceding ${top.runs} runs).`,
      asOfSeq: match.latestSeq,
    };
  }

  if (q.includes('run rate') || q.includes('crr')) {
    const crr = calculateRunRate(match.score, match.legalBalls);
    return {
      answer: `The current run rate is ${crr} runs per over (${match.score}/${match.wickets} in ${formatOvers(match.legalBalls)} overs).`,
      asOfSeq: match.latestSeq,
    };
  }

  if (q.includes('needed to win') || q.includes('target') || q.includes('remaining runs')) {
    if (match.currentInnings === 1 || match.target === null) {
      return {
        answer: `The match is still in the 1st innings (${match.score}/${match.wickets} in ${formatOvers(match.legalBalls)} overs), so no target has been set yet.`,
        asOfSeq: match.latestSeq,
      };
    }
    const needed = Math.max(0, match.target - match.score);
    const ballsLeft = Math.max(0, 120 - match.legalBalls);
    return {
      answer: `${match.teams[match.battingTeamIndex].name} need ${needed} more run${needed === 1 ? '' : 's'} from ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'} to reach the target of ${match.target}.`,
      asOfSeq: match.latestSeq,
    };
  }

  if (q.includes('sixes') || q.includes('how many six')) {
    const totalSixes = allBatters.reduce((sum, b) => sum + b.sixes, 0);
    return {
      answer: `A total of ${totalSixes} six${totalSixes === 1 ? '' : 'es'} have been scored in this match so far.`,
      asOfSeq: match.latestSeq,
    };
  }

  if (q.includes('fours') || q.includes('how many four')) {
    const totalFours = allBatters.reduce((sum, b) => sum + b.fours, 0);
    return {
      answer: `A total of ${totalFours} four${totalFours === 1 ? '' : 's'} have been scored in this match so far.`,
      asOfSeq: match.latestSeq,
    };
  }

  if (q.includes('strike rate')) {
    const qualified = allBatters.filter((b) => b.balls > 0);
    if (qualified.length === 0) return { answer: REFUSAL, asOfSeq: match.latestSeq };
    const top = [...qualified].sort((a, b) => b.strikeRate - a.strikeRate)[0];
    return {
      answer: `${top.name} has the highest strike rate at ${top.strikeRate} (${top.runs} runs off ${top.balls} balls).`,
      asOfSeq: match.latestSeq,
    };
  }

  if (q.includes('last over') || q.includes('recent')) {
    const recentBalls = await Ball.find({ matchId, matchCycleId: match.matchCycleId })
      .sort({ seq: -1 })
      .limit(6)
      .lean();
    if (recentBalls.length === 0) return { answer: REFUSAL, asOfSeq: match.latestSeq };
    const runs = recentBalls.reduce((s, b) => s + b.totalRuns, 0);
    const wickets = recentBalls.filter((b) => b.wicket?.isWicket).length;
    return {
      answer: `In the last ${recentBalls.length} deliveries, ${runs} run${runs === 1 ? '' : 's'} were scored with ${wickets} wicket${wickets === 1 ? '' : 's'}.`,
      asOfSeq: match.latestSeq,
    };
  }

  if (q.includes('summarize') || q.includes('summary') || q.includes('score')) {
    return {
      answer: `${currentInn.teamName} are ${currentInn.runs}/${currentInn.wickets} in ${currentInn.overs} overs (RR: ${currentInn.runRate}).`,
      asOfSeq: match.latestSeq,
    };
  }

  return { answer: REFUSAL, asOfSeq: match.latestSeq };
}
