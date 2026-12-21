import { env } from '../config/env';

export interface AIStatus {
  provider: string;
  configured: boolean;
  lastError: string | null;
}

let lastAiError: string | null = null;

export function getAIStatus(): AIStatus {
  const configured =
    (env.AI_PROVIDER === 'gemini' && Boolean(env.GEMINI_API_KEY)) ||
    (env.AI_PROVIDER === 'groq' && Boolean(env.GROQ_API_KEY));
  return {
    provider: env.AI_PROVIDER,
    configured,
    lastError: lastAiError,
  };
}

export async function generateAIText(
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 5000
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (env.AI_PROVIDER === 'gemini' && env.GEMINI_API_KEY) {
      const model = env.AI_MODEL || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 256 },
        }),
      });
      if (!res.ok) {
        throw new Error(`Gemini HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
      lastAiError = null;
      return text;
    }

    if (env.AI_PROVIDER === 'groq' && env.GROQ_API_KEY) {
      const model = env.AI_MODEL || 'llama-3.1-8b-instant';
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 256,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`Groq HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim() || null;
      lastAiError = null;
      return text;
    }

    return null;
  } catch (err) {
    lastAiError = (err as Error).message;
    return null;
  } finally {
    clearTimeout(timer);
  }
}
