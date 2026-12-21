import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PREDICTION_BUCKETS, PredictionBucket } from '@krikbuzz/shared';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Lock, CheckCircle2 } from 'lucide-react';

export function PredictionsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: matchData } = useQuery({
    queryKey: ['match', 'demo'],
    queryFn: () => apiFetch<{ match: any }>('/api/matches/demo'),
    refetchInterval: 3000,
  });

  const { data: myPreds } = useQuery({
    queryKey: ['my-predictions', 'demo'],
    queryFn: () => apiFetch<{ predictions: any[] }>('/api/matches/demo/predictions/me'),
    enabled: Boolean(user),
    refetchInterval: 5000,
  });

  const match = matchData?.match;
  const upcomingOver = match ? match.upcomingOver + (match.legalBalls % 6 > 0 ? 1 : 0) : 1;
  const innings = match?.currentInnings ?? 1;

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/matches/demo/predictions', {
        method: 'POST',
        body: JSON.stringify({ innings, over: upcomingOver, bucket: selectedBucket }),
      }),
    onSuccess: () => {
      setFeedback(`Prediction locked for Innings ${innings}, Over ${upcomingOver}: ${selectedBucket} runs!`);
      void queryClient.invalidateQueries({ queryKey: ['my-predictions', 'demo'] });
    },
    onError: (err: Error) => {
      setFeedback(err.message);
    },
  });

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <h1 className="text-2xl font-bold mb-1">Over-by-Over Predictions</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
          Predict total runs (including extras) for Over {upcomingOver} (Innings {innings}). Exact = 10 pts, Adjacent = 3 pts.
        </p>

        <div className="grid grid-cols-3 gap-3 mb-4">
          {PREDICTION_BUCKETS.map((b) => (
            <button
              key={b}
              onClick={() => setSelectedBucket(b)}
              className={`py-3 rounded-xl font-bold text-sm border transition-colors ${
                selectedBucket === b
                  ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
              }`}
            >
              {b} runs
            </button>
          ))}
        </div>

        {!user ? (
          <p className="text-sm text-amber-500 flex items-center gap-2">
            <Lock className="w-4 h-4" /> Please log in on the Profile page to submit predictions.
          </p>
        ) : (
          <button
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-sm disabled:opacity-50"
          >
            {mutation.isPending ? 'Submitting...' : `Submit Prediction for Over ${upcomingOver}`}
          </button>
        )}

        {feedback && (
          <p className="mt-3 text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> {feedback}
          </p>
        )}
      </div>

      {user && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <h2 className="font-semibold mb-3">Your Prediction History</h2>
          <div className="space-y-2">
            {(myPreds?.predictions ?? []).map((p: any) => (
              <div
                key={p._id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm"
              >
                <span>
                  Inn {p.innings} • Over {p.over} — Predicted <strong>{p.predictedBucket}</strong>
                </span>
                <span className={p.status === 'scored' ? 'text-emerald-500 font-bold' : 'text-slate-400'}>
                  {p.status === 'scored' ? `+${p.points} pts (Actual: ${p.actualRuns})` : 'Pending'}
                </span>
              </div>
            ))}
            {(myPreds?.predictions ?? []).length === 0 && (
              <p className="text-sm text-slate-500">No predictions submitted yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
