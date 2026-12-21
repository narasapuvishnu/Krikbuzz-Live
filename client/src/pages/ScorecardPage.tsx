import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../services/api';
import { useEffect } from 'react';

export function ScorecardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['scorecard', 'demo'],
    queryFn: () => apiFetch<{ scorecard: any }>('/api/matches/demo/scorecard'),
    refetchInterval: 6000,
  });

  useEffect(() => {
    if (data?.scorecard) {
      localStorage.setItem('krikbuzz_cached_scorecard', JSON.stringify(data.scorecard));
    }
  }, [data]);

  const cachedRaw = localStorage.getItem('krikbuzz_cached_scorecard');
  const scorecard = data?.scorecard ?? (cachedRaw ? JSON.parse(cachedRaw) : null);
  const isCached = !data?.scorecard && Boolean(scorecard);

  if (isLoading && !scorecard) {
    return <div className="animate-pulse h-64 bg-slate-200 dark:bg-slate-800 rounded-2xl" />;
  }

  if (error && !scorecard) {
    return <p className="text-red-500">Unable to load scorecard.</p>;
  }

  const inningsList = [scorecard?.innings1, scorecard?.innings2].filter(Boolean);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Full Scorecard</h1>
        {isCached && (
          <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-500 text-xs font-semibold">
            Cached Offline Scorecard
          </span>
        )}
      </div>

      {inningsList.map((inn: any) => (
        <div
          key={inn.innings}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-lg font-bold">
              Innings {inn.innings}: {inn.teamName}
            </h2>
            <span className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {inn.runs}/{inn.wickets} ({inn.overs} ov)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2">Batter</th>
                  <th className="py-2">R</th>
                  <th className="py-2">B</th>
                  <th className="py-2">4s</th>
                  <th className="py-2">6s</th>
                  <th className="py-2">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inn.batters.map((b: any) => (
                  <tr key={b.name}>
                    <td className="py-2">
                      <p className="font-medium">{b.name}</p>
                      <p className="text-xs text-slate-500">{b.dismissal}</p>
                    </td>
                    <td className="py-2 font-semibold">{b.runs}</td>
                    <td className="py-2">{b.balls}</td>
                    <td className="py-2">{b.fours}</td>
                    <td className="py-2">{b.sixes}</td>
                    <td className="py-2">{b.strikeRate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2">Bowler</th>
                  <th className="py-2">O</th>
                  <th className="py-2">M</th>
                  <th className="py-2">R</th>
                  <th className="py-2">W</th>
                  <th className="py-2">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inn.bowlers.map((bw: any) => (
                  <tr key={bw.name}>
                    <td className="py-2 font-medium">{bw.name}</td>
                    <td className="py-2">{bw.overs}</td>
                    <td className="py-2">{bw.maidens}</td>
                    <td className="py-2">{bw.runs}</td>
                    <td className="py-2 font-semibold">{bw.wickets}</td>
                    <td className="py-2">{bw.economy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
