import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../services/api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { Trophy } from 'lucide-react';

export function LeaderboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['leaderboard', 'demo'],
    queryFn: () => apiFetch<{ leaderboard: any[] }>('/api/matches/demo/leaderboard'),
    refetchInterval: 10000,
  });

  const { leaderboardUpdate } = useMatchSocket('demo');
  const rows = leaderboardUpdate ?? data?.leaderboard ?? [];

  return (
    <div className="max-w-3xl mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
      <div className="flex items-center gap-2 mb-5">
        <Trophy className="w-5 h-5 text-amber-400" />
        <h1 className="text-2xl font-bold">Match Leaderboard</h1>
      </div>

      {isLoading ? (
        <div className="animate-pulse h-40 bg-slate-200 dark:bg-slate-800 rounded-xl" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">No scored predictions yet. Be the first to predict!</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Rank</th>
                <th className="py-2">Fan</th>
                <th className="py-2">Points</th>
                <th className="py-2">Accuracy</th>
                <th className="py-2">Predictions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r: any, idx: number) => (
                <tr key={r.userId || idx}>
                  <td className="py-2.5 font-bold">#{idx + 1}</td>
                  <td className="py-2.5 font-medium">{r.username}</td>
                  <td className="py-2.5 font-bold text-emerald-500">{r.points}</td>
                  <td className="py-2.5">{r.accuracy}%</td>
                  <td className="py-2.5">{r.totalPredictions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
