import { formatOvers, calculateRunRate } from '@krikbuzz/shared';
import { Ball } from '../models/Ball';
import { Match } from '../models/Match';

export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  dismissal: string;
  isOut: boolean;
}

export interface BowlerStat {
  name: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
  extras: number;
}

export interface InningsScorecard {
  innings: 1 | 2;
  teamName: string;
  shortName: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: { total: number; wides: number; noballs: number; byes: number; legbyes: number };
  batters: BatterStat[];
  bowlers: BowlerStat[];
  fallOfWickets: Array<{ wicketNumber: number; player: string; score: number; over: string }>;
}

export async function buildScorecard(matchId: string) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;

  const balls = await Ball.find({
    matchId,
    matchCycleId: match.matchCycleId,
  })
    .sort({ seq: 1 })
    .lean();

  const buildInnings = (inningsNum: 1 | 2): InningsScorecard | null => {
    const innBalls = balls.filter((b) => b.innings === inningsNum);
    if (innBalls.length === 0 && inningsNum === 2 && match.currentInnings === 1) {
      return null;
    }

    const team = inningsNum === 1 ? match.teams[0] : match.teams[1];
    const batterMap = new Map<string, BatterStat>();
    const bowlerMap = new Map<string, BowlerStat>();
    const overRunsMap = new Map<string, { runs: number; legalBalls: number; bowler: string }>();
    const fallOfWickets: InningsScorecard['fallOfWickets'] = [];
    const extras = { total: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0 };

    let totalRuns = 0;
    let totalWickets = 0;
    let totalLegalBalls = 0;

    for (const b of innBalls) {
      totalRuns += b.totalRuns;
      if (b.isLegal) totalLegalBalls += 1;

      if (b.extras > 0) {
        extras.total += b.extras;
        if (b.extraType === 'wide') extras.wides += b.extras;
        if (b.extraType === 'noball') extras.noballs += b.extras;
        if (b.extraType === 'bye') extras.byes += b.extras;
        if (b.extraType === 'legbye') extras.legbyes += b.extras;
      }

      // Batter stats
      if (!batterMap.has(b.striker)) {
        batterMap.set(b.striker, {
          name: b.striker,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          strikeRate: 0,
          dismissal: 'not out',
          isOut: false,
        });
      }
      const batter = batterMap.get(b.striker)!;
      if (b.extraType !== 'wide') {
        batter.balls += 1;
      }
      batter.runs += b.batterRuns;
      if (b.batterRuns === 4) batter.fours += 1;
      if (b.batterRuns === 6) batter.sixes += 1;
      batter.strikeRate = batter.balls > 0 ? Number(((batter.runs / batter.balls) * 100).toFixed(1)) : 0;

      if (b.wicket?.isWicket && b.wicket.playerOut) {
        totalWickets += 1;
        const outBatter = batterMap.get(b.wicket.playerOut) ?? batter;
        outBatter.isOut = true;
        outBatter.dismissal =
          b.wicket.kind === 'caught' && b.wicket.fielder
            ? `c ${b.wicket.fielder} b ${b.bowler}`
            : b.wicket.kind === 'bowled'
              ? `b ${b.bowler}`
              : b.wicket.kind === 'lbw'
                ? `lbw b ${b.bowler}`
                : `${b.wicket.kind || 'out'} b ${b.bowler}`;

        fallOfWickets.push({
          wicketNumber: totalWickets,
          player: b.wicket.playerOut,
          score: b.scoreSnapshot.runs,
          over: b.scoreSnapshot.oversFormatted,
        });
      }

      // Bowler stats
      if (!bowlerMap.has(b.bowler)) {
        bowlerMap.set(b.bowler, {
          name: b.bowler,
          legalBalls: 0,
          overs: '0.0',
          maidens: 0,
          runs: 0,
          wickets: 0,
          economy: 0,
          extras: 0,
        });
      }
      const bowler = bowlerMap.get(b.bowler)!;
      if (b.isLegal) bowler.legalBalls += 1;
      const bowlerConceded = b.extraType === 'bye' || b.extraType === 'legbye' ? 0 : b.totalRuns;
      bowler.runs += bowlerConceded;
      if (b.extraType === 'wide' || b.extraType === 'noball') bowler.extras += b.extras;
      if (b.wicket?.isWicket && b.wicket.kind !== 'runout') bowler.wickets += 1;
      bowler.overs = formatOvers(bowler.legalBalls);
      bowler.economy = bowler.legalBalls > 0 ? Number(((bowler.runs * 6) / bowler.legalBalls).toFixed(2)) : 0;

      const overKey = `${b.over}-${b.bowler}`;
      const overEntry = overRunsMap.get(overKey) ?? { runs: 0, legalBalls: 0, bowler: b.bowler };
      overEntry.runs += bowlerConceded;
      if (b.isLegal) overEntry.legalBalls += 1;
      overRunsMap.set(overKey, overEntry);
    }

    for (const entry of overRunsMap.values()) {
      if (entry.legalBalls === 6 && entry.runs === 0) {
        const bowler = bowlerMap.get(entry.bowler);
        if (bowler) bowler.maidens += 1;
      }
    }

    return {
      innings: inningsNum,
      teamName: team.name,
      shortName: team.shortName,
      runs: totalRuns,
      wickets: totalWickets,
      legalBalls: totalLegalBalls,
      overs: formatOvers(totalLegalBalls),
      runRate: calculateRunRate(totalRuns, totalLegalBalls),
      extras,
      batters: Array.from(batterMap.values()),
      bowlers: Array.from(bowlerMap.values()),
      fallOfWickets,
    };
  };

  return {
    matchId: match.matchId,
    matchCycleId: match.matchCycleId,
    title: match.title,
    status: match.status,
    resultText: match.resultText,
    innings1: buildInnings(1),
    innings2: buildInnings(2),
  };
}
