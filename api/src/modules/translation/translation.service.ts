import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { Repository } from 'typeorm';
import { TranslationCacheEntity } from '../../database/entities';

/** Languages the site can be shown in. English is the source (no translation). */
export const SUPPORTED_LANGS = ['en', 'lv'] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

const LANG_NAMES: Record<string, string> = { lv: 'Latvian', en: 'English' };

/**
 * Translates the couple's content into a target language using the same OpenAI
 * key the chatbot uses, caching every result so each string is only translated
 * once per language. Falls back to the original English text on any failure so
 * the site never breaks because a translation could not be produced.
 */
@Injectable()
export class TranslationService {
  constructor(
    @InjectRepository(TranslationCacheEntity)
    private readonly cache: Repository<TranslationCacheEntity>,
    private readonly config: ConfigService,
  ) {}

  static isSupported(lang: string | undefined | null): lang is Lang {
    return !!lang && (SUPPORTED_LANGS as readonly string[]).includes(lang);
  }

  private key(lang: string, text: string) {
    return createHash('sha256').update(`${lang}::${text}`).digest('hex');
  }

  /** Strings we never translate (URLs, pure numbers/dates/times, empty). */
  private passthrough(text: string): boolean {
    const s = (text ?? '').trim();
    if (!s) return true;
    if (/^https?:\/\//i.test(s)) return true;
    if (/^[\d\s.,:/–—-]+$/.test(s)) return true;
    return false;
  }

  /**
   * Translates each string to [lang]. English (or unsupported) returns the
   * input unchanged. Preserves array order and length.
   */
  async translateMany(texts: string[], lang: string): Promise<string[]> {
    if (lang === 'en' || !TranslationService.isSupported(lang) || texts.length === 0) {
      return texts;
    }

    const result = [...texts];
    const missingIndexes: number[] = [];
    const missingTexts: string[] = [];

    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      if (this.passthrough(text)) {
        result[i] = text;
        continue;
      }
      const hash = this.key(lang, text);
      const cached = await this.cache.findOne({ where: { hash } }).catch(() => null);
      if (cached) {
        result[i] = cached.translated;
      } else {
        missingIndexes.push(i);
        missingTexts.push(text);
      }
    }

    if (missingTexts.length) {
      const translated = await this.callOpenAi(missingTexts, lang).catch(() => null);
      if (translated && translated.length === missingTexts.length) {
        for (let j = 0; j < missingTexts.length; j++) {
          const idx = missingIndexes[j];
          const value = translated[j] ?? missingTexts[j];
          result[idx] = value;
          await this.cache
            .save(this.cache.create({ hash: this.key(lang, missingTexts[j]), lang, translated: value }))
            .catch(() => undefined);
        }
      }
      // On failure the missing entries keep their original English text.
    }

    return result;
  }

  /** Translates a single string (convenience over [translateMany]). */
  async translate(text: string, lang: string): Promise<string> {
    const [out] = await this.translateMany([text], lang);
    return out ?? text;
  }

  private async callOpenAi(texts: string[], lang: string): Promise<string[]> {
    const apiKey = this.config.get<string>('OPENAI_API_KEY');
    if (!apiKey) throw new Error('OPENAI_API_KEY missing');
    const model = this.config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    const langName = LANG_NAMES[lang] ?? lang;

    const system = [
      `You are a professional translator for a wedding website. Translate each string in the input JSON array "t" from English into ${langName}.`,
      'Rules:',
      `- Keep the tone warm, natural and correct ${langName}.`,
      '- Preserve formatting markers EXACTLY: **bold**, *italic*, "## " headings, "- " bullets, and blank lines.',
      '- For links [text](url): translate the visible text but keep the url unchanged.',
      '- Do NOT translate personal names, brand names, email addresses, phone numbers, or URLs.',
      '- Return ONLY a JSON object of the form {"t": [ ... ]} with the translations in the SAME order and SAME length as the input.',
    ].join('\n');

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify({ t: texts }) },
        ],
      }),
    });

    if (!response.ok) throw new Error(`OpenAI translate failed: ${response.status}`);
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('Empty translation response');
    const parsed = JSON.parse(content) as { t?: unknown };
    if (!Array.isArray(parsed.t)) throw new Error('Malformed translation response');
    return parsed.t.map((v) => (typeof v === 'string' ? v : String(v ?? '')));
  }
}
