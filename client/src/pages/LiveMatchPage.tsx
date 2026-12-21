import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../services/api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { calculateRunRate } from '@krikbuzz/shared';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { Radio, Wifi, WifiOff } from 'lucide-react';

export function LiveMatchPage() {
  const { data } = useQuery({
    queryKey: ['match', 'demo'],
    queryFn: () => apiFetch<{ match: any }>('/api/matches/demo'),
    refetchInterval: 10000,
  });

  const { status, balls, inningsSummary } = useMatchSocket('demo');
  const match = data?.match;
  const latest = balls[0];

  const runs = latest ? latest.totalRuns : match?.score ?? 0;
  const wickets = latest ? latest.wickets : match?.wickets ?? 0;
  const legalBalls = latest ? latest.legalBalls : match?.legalBalls ?? 0;
  const overs = latest ? latest.oversFormatted : match?.oversFormatted ?? '0.0';
  const crr = calculateRunRate(runs, legalBalls);
  const target = match?.target ?? null;
  const remainingRuns = target ? Math.max(0, target - runs) : null;
  const remainingBalls = Math.max(0, 120 - legalBalls);
  const rrr = remainingRuns !== null && remainingBalls > 0 ? Number(((remainingRuns * 6) / remainingBalls).toFixed(2)) : null;

  // Group recent balls by over for chart
  const overMap = new Map<number, number>();
  for (const b of balls) {
    overMap.set(b.over, (overMap.get(b.over) ?? 0) + b.runs);
  }
  const chartData = Array.from(overMap.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(-10)
    .map(([over, r]) => ({ over: `Ov ${over}`, runs: r }));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-red-500 animate-pulse" />
            <h1 className="text-lg font-bold">{match?.title || 'Emerald Titans vs Midnight Strikers'}</h1>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              status === 'live'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : status === 'offline'
                  ? 'bg-red-500/15 text-red-500'
                  : 'bg-amber-500/15 text-amber-500'
            }`}
          >
            {status === 'offline' ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            {status.toUpperCase()}
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 items-center">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Innings {latest?.innings ?? match?.currentInnings ?? 1}
            </p>
            <div className="text-4xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {runs}/{wickets}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">Overs: {overs} • CRR: {crr}</p>
            {target && (
              <p className="text-xs text-amber-500 mt-1">
                Target: {target} • Need {remainingRuns} off {remainingBalls} balls (RRR: {rrr ?? '-'})
              </p>
            )}
          </div>

          <div className="text-sm space-y-1">
            <p className="text-xs uppercase text-slate-400">On Crease</p>
            <p className="font-semibold">Striker: {latest?.striker || '-'}</p>
            <p className="text-slate-600 dark:text-slate-300">Non-Striker: {latest?.nonStriker || '-'}</p>
            <p className="text-slate-600 dark:text-slate-300">Bowler: {latest?.bowler || '-'}</p>
          </div>

          <div>
            <p className="text-xs uppercase text-slate-400 mb-2">Last 6 Balls</p>
            <div className="flex flex-wrap gap-1.5">
              {balls.slice(0, 6).map((b) => (
                <span
                  key={b.seq}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                    b.wicket?.isWicket
                      ? 'bg-red-500 text-white'
                      : b.batterRuns === 6
                        ? 'bg-blue-500 text-white'
                        : b.batterRuns === 4
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                >
                  {b.wicket?.isWicket ? 'W' : b.runs}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {inningsSummary && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-sm">
          <p className="font-semibold text-emerald-600 dark:text-emerald-400 mb-1">
            Innings {inningsSummary.innings} AI Summary
          </p>
          <p>{inningsSummary.summary}</p>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-semibold mb-4">Ball-by-Ball Commentary</h2>
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {balls.map((b) => (
              <div
                key={b.seq}
                className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
              >
                <span
                  className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold ${
                    b.wicket?.isWicket
                      ? 'bg-red-500 text-white'
                      : b.batterRuns === 6
                        ? 'bg-blue-500 text-white'
                        : b.batterRuns === 4
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  {b.wicket?.isWicket ? 'W' : b.runs}
                </span>
                <div className="text-sm">
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                    Over {b.oversFormatted} • {b.bowler} to {b.striker}
                  </p>
                  <p>{b.commentary || `${b.striker} scores ${b.runs} run(s).`}</p>
                </div>
              </div>
            ))}
            {balls.length === 0 && <p className="text-sm text-slate-500">Waiting for live deliveries...</p>}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-semibold mb-4">Runs Per Over</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="over" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip />
                <Bar dataKey="runs" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
