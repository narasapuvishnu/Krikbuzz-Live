import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Radio, ArrowRight, Activity } from 'lucide-react';
import { apiFetch } from '../services/api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { BallEventDTO, calculateRunRate } from '@krikbuzz/shared';

interface MatchSummary {
  matchId: string;
  title: string;
  status: string;
  currentInnings: 1 | 2;
  score: number;
  wickets: number;
  legalBalls: number;
  oversFormatted: string;
  currentRunRate: number;
  target: number | null;
  teams: Array<{ name: string; shortName: string; color: string }>;
  battingTeamIndex: number;
  bowlingTeamIndex: number;
}

export function HomePage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['matches'],
    queryFn: () => apiFetch<{ matches: MatchSummary[] }>('/api/matches'),
    refetchInterval: 10000,
  });

  const { balls, status: wsStatus } = useMatchSocket('demo');
  const match = data?.matches.find((m) => m.matchId === 'demo') ?? data?.matches[0];
  const latestBall: BallEventDTO | undefined = balls[0];

  const displayScore = latestBall ? latestBall.totalRuns : match?.score ?? 0;
  const displayWickets = latestBall ? latestBall.wickets : match?.wickets ?? 0;
  const displayOvers = latestBall ? latestBall.oversFormatted : match?.oversFormatted ?? '0.0';
  const displayCrr = latestBall
    ? calculateRunRate(latestBall.totalRuns, latestBall.legalBalls)
    : match?.currentRunRate ?? 0;

  const recentWickets = balls.filter((b) => b.wicket?.isWicket).slice(0, 3);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white p-6 md:p-8 shadow-xl border border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/20 text-red-400 text-xs font-semibold uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            Live Demo Match
          </span>
          <span className="text-xs text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            Feed: {wsStatus}
          </span>
        </div>

        {isLoading ? (
          <div className="animate-pulse space-y-4">
            <div className="h-7 bg-slate-800 rounded w-1/2" />
            <div className="h-12 bg-slate-800 rounded w-1/3" />
          </div>
        ) : error ? (
          <p className="text-red-400 text-sm">Failed to load match data. Please check backend connection.</p>
        ) : match ? (
          <div className="grid md:grid-cols-2 gap-6 items-center">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold mb-2">{match.title}</h1>
              <p className="text-slate-400 text-sm mb-4">
                Innings {latestBall?.innings ?? match.currentInnings} • {match.status.toUpperCase()}
                {match.target ? ` • Target ${match.target}` : ''}
              </p>
              <div className="flex items-baseline gap-3">
                <span className="text-4xl md:text-5xl font-extrabold text-emerald-400">
                  {displayScore}/{displayWickets}
                </span>
                <span className="text-lg text-slate-300">({displayOvers} ov)</span>
              </div>
              <p className="text-sm text-slate-400 mt-2">Current Run Rate: {displayCrr}</p>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400 mb-2">Last 6 Deliveries</p>
                <div className="flex flex-wrap gap-2">
                  {balls.slice(0, 6).map((b) => (
                    <span
                      key={b.seq}
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold ${
                        b.wicket?.isWicket
                          ? 'bg-red-500 text-white'
                          : b.batterRuns === 6
                            ? 'bg-blue-500 text-white'
                            : b.batterRuns === 4
                              ? 'bg-emerald-500 text-white'
                              : 'bg-slate-800 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {b.wicket?.isWicket ? 'W' : b.runs}
                    </span>
                  ))}
                  {balls.length === 0 && <span className="text-xs text-slate-500">Waiting for next delivery...</span>}
                </div>
              </div>

              {recentWickets.length > 0 && (
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-400 mb-1">Recent Wickets</p>
                  <div className="space-y-1">
                    {recentWickets.map((w) => (
                      <p key={w.seq} className="text-xs text-red-300">
                        {w.wicket.playerOut} ({w.wicket.kind}) — {w.totalRuns}/{w.wickets} ({w.oversFormatted})
                      </p>
                    ))}
                  </div>
                </div>
              )}

              <Link
                to="/live"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-sm transition-colors"
              >
                <Radio className="w-4 h-4" />
                Open Live Match Centre
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
