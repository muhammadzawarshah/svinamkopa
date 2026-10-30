import { ConfigService } from '@nestjs/config';

export type AiMessage = { role: 'system' | 'user' | 'assistant'; content: string };

/** Tried in order when the chosen OpenRouter model is rate-limited or down. */
const DEFAULT_FALLBACK_MODELS = 'google/gemini-2.5-flash,openai/gpt-4o-mini';
/**
 * Room for "thinking" on top of the answer. Newer Gemini models always reason
 * first and count it against max_tokens; without this the reply is cut off or
 * comes back empty.
 */
const REASONING_HEADROOM_TOKENS = 1200;

/**
 * The OpenRouter-only part of a request: the configured model plus fallbacks
 * OpenRouter switches to on a rate limit or outage, and a small reasoning
 * budget. Shared with the translation agent.
 */
export function openRouterOptions(config: ConfigService): {
  model: string;
  models: string[];
  reasoning: { effort: 'low'; exclude: true };
} {
  const model = config.get<string>('OPENROUTER_MODEL', 'google/gemini-2.5-flash').trim();
  const fallbacks = (config.get<string>('OPENROUTER_FALLBACK_MODELS') ?? DEFAULT_FALLBACK_MODELS)
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return {
    model,
    models: [model, ...fallbacks.filter((id) => id !== model)],
    reasoning: { effort: 'low', exclude: true },
  };
}

/**
 * One chat completion through OpenRouter, or through OpenAI when only that key
 * is set. Resolves to null when neither key is configured, so callers can fall
 * back to their non-AI path; throws when a configured provider fails.
 */
export async function aiChat(
  config: ConfigService,
  messages: AiMessage[],
  options: { title: string; temperature?: number; maxTokens?: number },
): Promise<string | null> {
  const openrouterKey = config.get<string>('OPENROUTER_API_KEY')?.trim();
  const openaiKey = config.get<string>('OPENAI_API_KEY')?.trim();
  if (!openrouterKey && !openaiKey) return null;

  const endpoint = openrouterKey
    ? 'https://openrouter.ai/api/v1/chat/completions'
    : 'https://api.openai.com/v1/chat/completions';
  const routing = openrouterKey ? openRouterOptions(config) : null;
  const model = routing?.model ?? config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${openrouterKey ?? openaiKey}`,
  };
  if (openrouterKey) {
    headers['HTTP-Referer'] = config.get<string>('APP_URL', 'http://localhost:3000');
    headers['X-Title'] = options.title;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      ...(routing ?? { model }),
      temperature: options.temperature ?? 0.3,
      max_tokens: (options.maxTokens ?? 400) + (routing ? REASONING_HEADROOM_TOKENS : 0),
      messages,
    }),
  });
  if (!response.ok) throw new Error(`AI request failed: ${response.status}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Empty AI response');
  return text;
}
