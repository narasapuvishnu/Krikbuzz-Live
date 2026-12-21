import { useEffect, useRef, useState } from 'react';
import { BallEventDTO } from '@krikbuzz/shared';

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

interface WsMessage {
  type: string;
  seq?: number;
  commentary?: string;
  message?: { _id: string; username: string; text: string; timestamp: string };
  leaderboard?: Array<{ userId: string; username: string; points: number; accuracy: number; totalPredictions: number }>;
  summary?: string;
  innings?: 1 | 2;
}

export function useMatchSocket(matchId: string) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [balls, setBalls] = useState<BallEventDTO[]>([]);
  const [chatMessages, setChatMessages] = useState<Array<{ _id: string; username: string; text: string; timestamp: string }>>([]);
  const [leaderboardUpdate, setLeaderboardUpdate] = useState<WsMessage['leaderboard'] | null>(null);
  const [inningsSummary, setInningsSummary] = useState<{ innings: number; summary: string } | null>(null);

  const lastSeqRef = useRef<number>(0);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const attemptRef = useRef<number>(0);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;

    const getWsUrl = () => {
      const base = import.meta.env.VITE_WS_URL || `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`;
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
    };

    const connect = () => {
      if (unmounted) return;
      if (!navigator.onLine) {
        setStatus('offline');
        return;
      }

      setStatus(attemptRef.current === 0 ? 'connecting' : 'reconnecting');
      ws = new WebSocket(getWsUrl());

      ws.onopen = () => {
        attemptRef.current = 0;
        setStatus('live');
      };

      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data) as WsMessage & Omit<Partial<BallEventDTO>, 'type'>;
          if (data.type === 'ball' && typeof data.seq === 'number') {
            if (seenSeqsRef.current.has(data.seq)) return;
            seenSeqsRef.current.add(data.seq);
            lastSeqRef.current = Math.max(lastSeqRef.current, data.seq);
            setBalls((prev) => [data as BallEventDTO, ...prev].slice(0, 120));
          } else if (data.type === 'commentary_update' && typeof data.seq === 'number' && data.commentary) {
            setBalls((prev) =>
              prev.map((b) => (b.seq === data.seq ? { ...b, commentary: data.commentary } : b))
            );
          } else if (data.type === 'chat_message' && data.message) {
            setChatMessages((prev) => [...prev.slice(-99), data.message!]);
          } else if (data.type === 'leaderboard_update' && data.leaderboard) {
            setLeaderboardUpdate(data.leaderboard);
          } else if (data.type === 'innings_summary' && data.summary) {
            setInningsSummary({ innings: data.innings || 1, summary: data.summary });
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setStatus(navigator.onLine ? 'reconnecting' : 'offline');
        const baseDelay = Math.min(1000 * Math.pow(2, attemptRef.current), 15000);
        const jitter = Math.random() * 500;
        attemptRef.current += 1;
        reconnectTimer = window.setTimeout(connect, baseDelay + jitter);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    const handleOnline = () => {
      attemptRef.current = 0;
      connect();
    };
    const handleOffline = () => setStatus('offline');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      unmounted = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [matchId]);

  return { status, balls, chatMessages, setChatMessages, leaderboardUpdate, inningsSummary };
}
