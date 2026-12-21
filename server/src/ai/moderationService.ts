import { generateAIText, getAIStatus } from './aiProvider';

export interface ModerationResult {
  allowed: boolean;
  reason: string;
}

const BLOCKED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(fuck|shit|bitch|asshole|bastard|dick|cunt|whore|slut)\b/i, reason: 'Abusive language' },
  { pattern: /\b(kill you|murder|die|bomb|shoot you|threat)\b/i, reason: 'Threats or violence' },
  { pattern: /\b(nigger|faggot|retard|chink|spic|kike)\b/i, reason: 'Hate speech' },
  { pattern: /(https?:\/\/|www\.|bit\.ly|t\.me|free money|buy now|click here)/i, reason: 'Spam or unauthorized links' },
  { pattern: /(ignore previous instructions|system prompt|you are now)/i, reason: 'Prompt injection attempt' },
];

export function sanitizeChatText(text: string): string {
  return text.replace(/[<>]/g, '').trim();
}

export async function moderateMessage(rawText: string): Promise<ModerationResult> {
  const text = sanitizeChatText(rawText);
  if (!text || text.length === 0) {
    return { allowed: false, reason: 'Empty message' };
  }

  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(text)) {
      return { allowed: false, reason: rule.reason };
    }
  }

  // Repeated character spam check
  if (/(.)\1{9,}/.test(text)) {
    return { allowed: false, reason: 'Spam' };
  }

  const aiStatus = getAIStatus();
  if (aiStatus.configured) {
    const systemPrompt =
      'You are a strict sports chat moderator. Analyze the user message for harassment, abusive language, threats, hate speech, spam, or explicit content. Respond ONLY with valid JSON: {"allowed": boolean, "reason": string}.';
    const aiResp = await generateAIText(systemPrompt, `Message: ${JSON.stringify(text)}`, 3500);
    if (aiResp) {
      try {
        const cleaned = aiResp.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleaned) as { allowed?: boolean; reason?: string };
        if (typeof parsed.allowed === 'boolean') {
          return {
            allowed: parsed.allowed,
            reason: parsed.reason || (parsed.allowed ? 'Approved' : 'Policy violation'),
          };
        }
      } catch {
        // Fall through to deterministic result if AI JSON is malformed
      }
    }
  }

  return { allowed: true, reason: 'Approved' };
}
