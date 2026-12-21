import { useState } from 'react';
import { apiFetch } from '../services/api';
import { Sparkles, Mic, Volume2, Send } from 'lucide-react';

const SUGGESTED = [
  'Who is the top scorer?',
  'Who has taken the most wickets?',
  'What is the current run rate?',
  'How many runs are needed to win?',
  'How many sixes have been scored?',
];

export function AskMatchPage() {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'ai'; text: string; asOfSeq?: number }>>([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);

  const ask = async (q: string) => {
    if (!q.trim() || loading) return;
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setQuestion('');
    setLoading(true);
    try {
      const res = await apiFetch<{ answer: string; asOfSeq: number }>('/api/matches/demo/ask', {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      });
      setMessages((prev) => [...prev, { role: 'ai', text: res.answer, asOfSeq: res.asOfSeq }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'ai', text: (err as Error).message }]);
    } finally {
      setLoading(false);
    }
  };

  const startVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Voice recognition is not supported in this browser.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setQuestion(transcript);
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const speak = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  };

  return (
    <div className="max-w-3xl mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-emerald-500" />
        <h1 className="text-2xl font-bold">Ask the Match (Grounded AI)</h1>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTED.map((q) => (
          <button
            key={q}
            onClick={() => void ask(q)}
            className="text-xs px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-emerald-500/20 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="space-y-3 min-h-[240px] max-h-[380px] overflow-y-auto p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`p-3 rounded-xl text-sm ${
              m.role === 'user'
                ? 'bg-emerald-500/15 ml-auto max-w-[80%]'
                : 'bg-white dark:bg-slate-800 mr-auto max-w-[85%] border border-slate-200 dark:border-slate-700'
            }`}
          >
            <p>{m.text}</p>
            {m.role === 'ai' && (
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>{m.asOfSeq ? `Verified as of ball #${m.asOfSeq}` : ''}</span>
                <button onClick={() => speak(m.text)} className="inline-flex items-center gap-1 hover:text-emerald-400">
                  <Volume2 className="w-3.5 h-3.5" /> Listen
                </button>
              </div>
            )}
          </div>
        ))}
        {messages.length === 0 && (
          <p className="text-sm text-slate-500">Ask any question about the live match statistics.</p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex gap-2"
      >
        <button
          type="button"
          onClick={startVoice}
          className={`p-2.5 rounded-xl border ${
            listening ? 'bg-red-500 text-white border-red-500' : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
          }`}
          title="Voice input"
        >
          <Mic className="w-4 h-4" />
        </button>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about top scorer, run rate, target..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-sm disabled:opacity-50 flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" />
          Ask
        </button>
      </form>
    </div>
  );
}
