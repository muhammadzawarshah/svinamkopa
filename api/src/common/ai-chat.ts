import { ConfigService } from '@nestjs/config';

export type AiMessage = { role: 'system' | 'user' | 'assistant'; content: string };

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
  const model = openrouterKey
    ? config.get<string>('OPENROUTER_MODEL', 'google/gemini-2.5-flash')
    : config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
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
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      model,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 400,
      messages,
    }),
  });
  if (!response.ok) throw new Error(`AI request failed: ${response.status}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Empty AI response');
  return text;
}
