import { Match } from '../models/Match';
import { buildScorecard } from '../services/scorecardService';
import { wsHub } from '../websocket/wsHub';
import { generateAIText, getAIStatus } from './aiProvider';

export async function generateInningsSummary(matchId: string, innings: 1 | 2): Promise<void> {
  const match = await Match.findOne({ matchId });
  if (!match) return;

  if (innings === 1 && match.innings1Summary) return;
  if (innings === 2 && match.innings2Summary) return;

  const scorecard = await buildScorecard(matchId);
  const inn = innings === 1 ? scorecard?.innings1 : scorecard?.innings2;
  if (!inn) return;

  const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];

  let summary = `${inn.teamName} finished Innings ${innings} at ${inn.runs}/${inn.wickets} in ${inn.overs} overs (RR ${inn.runRate}).`;
  if (topBatter) {
    summary += ` Top scorer: ${topBatter.name} (${topBatter.runs} off ${topBatter.balls}).`;
  }
  if (topBowler) {
    summary += ` Best bowler: ${topBowler.name} (${topBowler.wickets}/${topBowler.runs}).`;
  }

  if (getAIStatus().configured) {
    const systemPrompt =
      'Summarize this cricket innings in 2 concise sentences using ONLY the provided verified stats.';
    const aiSummary = await generateAIText(
      systemPrompt,
      JSON.stringify({
        team: inn.teamName,
        innings,
        runs: inn.runs,
        wickets: inn.wickets,
        overs: inn.overs,
        runRate: inn.runRate,
        topBatter: topBatter ? { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls } : null,
        topBowler: topBowler ? { name: topBowler.name, wickets: topBowler.wickets, runs: topBowler.runs } : null,
      }),
      4000
    );
    if (aiSummary && aiSummary.length > 20) {
      summary = aiSummary;
    }
  }

  if (innings === 1) {
    match.innings1Summary = summary;
  } else {
    match.innings2Summary = summary;
  }
  await match.save();

  wsHub.broadcast(matchId, {
    type: 'innings_summary',
    matchId,
    innings,
    summary,
  });
}
