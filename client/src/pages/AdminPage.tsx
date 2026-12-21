import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Play, Pause, Zap } from 'lucide-react';

export function AdminPage() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-status'],
    queryFn: () => apiFetch<any>('/api/admin/status'),
    enabled: user?.role === 'admin',
    refetchInterval: 4000,
  });

  const pauseMut = useMutation({
    mutationFn: () => apiFetch('/api/admin/simulator/pause', { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-status'] }),
  });

  const resumeMut = useMutation({
    mutationFn: () => apiFetch('/api/admin/simulator/resume', { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-status'] }),
  });

  const simMut = useMutation({
    mutationFn: () => apiFetch('/api/matches/demo/simulate', { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-status'] }),
  });

  if (user?.role !== 'admin') {
    return <p className="text-red-500 font-semibold">403 Forbidden: Admin access required.</p>;
  }

  if (isLoading) return <div className="animate-pulse h-48 bg-slate-200 dark:bg-slate-800 rounded-2xl" />;
  if (error) return <p className="text-red-500">{(error as Error).message}</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Admin Control Centre</h1>

      <div className="grid sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Simulator</p>
          <p className="text-lg font-bold text-emerald-500">
            {data.simulator.paused ? 'PAUSED' : 'RUNNING'}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">WS Clients</p>
          <p className="text-lg font-bold">{data.wsClients}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">AI Provider</p>
          <p className="text-lg font-bold">{data.ai.provider} ({data.ai.configured ? 'Active' : 'Fallback'})</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Moderation</p>
          <p className="text-lg font-bold">{data.moderation.approved} ok / {data.moderation.rejected} blocked</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => pauseMut.mutate()}
          className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm flex items-center gap-1.5"
        >
          <Pause className="w-4 h-4" /> Pause Simulator
        </button>
        <button
          onClick={() => resumeMut.mutate()}
          className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-sm flex items-center gap-1.5"
        >
          <Play className="w-4 h-4" /> Resume Simulator
        </button>
        <button
          onClick={() => simMut.mutate()}
          className="px-4 py-2 rounded-xl bg-blue-500 text-white font-semibold text-sm flex items-center gap-1.5"
        >
          <Zap className="w-4 h-4" /> Simulate 1 Delivery
        </button>
      </div>
    </div>
  );
}
