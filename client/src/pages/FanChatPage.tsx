import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../services/api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { useAuth } from '../context/AuthContext';
import { Send, AlertCircle } from 'lucide-react';

export function FanChatPage() {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data } = useQuery({
    queryKey: ['chat', 'demo'],
    queryFn: () => apiFetch<{ messages: Array<{ _id: string; username: string; text: string; timestamp: string }> }>('/api/matches/demo/chat'),
  });

  const { chatMessages, setChatMessages } = useMatchSocket('demo');

  useEffect(() => {
    if (data?.messages) {
      setChatMessages(data.messages);
    }
  }, [data, setChatMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setErrorMsg(null);
    setSending(true);
    try {
      await apiFetch('/api/matches/demo/chat', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setText('');
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col h-[70vh]">
      <h1 className="text-xl font-bold mb-3">Live Fan Chat</h1>

      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 mb-4">
        {chatMessages.map((m) => (
          <div key={m._id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-sm">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">{m.username}</span>
              <span>{new Date(m.timestamp).toLocaleTimeString()}</span>
            </div>
            <p>{m.text}</p>
          </div>
        ))}
        {chatMessages.length === 0 && (
          <p className="text-sm text-slate-500">No messages yet. Start the conversation!</p>
        )}
        <div ref={bottomRef} />
      </div>

      {errorMsg && (
        <div className="mb-2 p-2.5 rounded-lg bg-red-500/15 text-red-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSend} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!user || sending}
          placeholder={user ? 'Say something about the match...' : 'Log in on Profile to chat'}
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <button
          type="submit"
          disabled={!user || sending || !text.trim()}
          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-sm disabled:opacity-50 flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" />
          Send
        </button>
      </form>
    </div>
  );
}
