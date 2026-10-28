import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { Repository } from 'typeorm';
import { TranslationCacheEntity } from '../../database/entities';

export const SUPPORTED_LANGS = ['en', 'lv'] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

const LANG_NAMES: Record<string, string> = { lv: 'Latvian', en: 'English' };

/**
 * AI Translation Agent powered by OpenRouter API (with OpenAI fallback).
 * Performs bidirectional translation between English (EN) and Latvian (LV):
 * - If user enters Latvian text and viewer selects English (EN) -> translates to English.
 * - If user enters English text and viewer selects Latvian (LV) -> translates to Latvian.
 * - If text is already in the target language -> kept unchanged.
 * - Every translation is permanently cached in PostgreSQL (TranslationCacheEntity).
 */
@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);

  constructor(
    @InjectRepository(TranslationCacheEntity)
    private readonly cache: Repository<TranslationCacheEntity>,
    private readonly config: ConfigService,
  ) {}

  static isSupported(lang: string | undefined | null): lang is Lang {
    return !!lang && (SUPPORTED_LANGS as readonly string[]).includes(lang as Lang);
  }

  private key(lang: string, text: string) {
    return createHash('sha256').update(lang + '::' + text.trim()).digest('hex');
  }

  /** Strings we never translate (URLs, pure numbers/dates/times, empty, symbols). */
  private passthrough(text: string): boolean {
    const s = (text ?? '').trim();
    if (!s) return true;
    if (/^https?:\/\//i.test(s)) return true;
    if (/^[\d\s.,:/–—\-+@#*()_\[\]]+$/.test(s)) return true;
    return false;
  }

  /**
   * Returns current AI agent status and provider info.
   */
  getStatus() {
    const openrouterKey = this.config.get<string>('OPENROUTER_API_KEY')?.trim();
    const openaiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    const openrouterModel = this.config.get<string>('OPENROUTER_MODEL', 'google/gemini-2.5-flash');
    const openaiModel = this.config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');

    if (openrouterKey && openrouterKey.length > 0) {
      return {
        configured: true,
        provider: 'openrouter' as const,
        model: openrouterModel,
        supportedLangs: SUPPORTED_LANGS,
        status: 'Active (OpenRouter AI Agent)',
      };
    }
    if (openaiKey && openaiKey.length > 0) {
      return {
        configured: true,
        provider: 'openai' as const,
        model: openaiModel,
        supportedLangs: SUPPORTED_LANGS,
        status: 'Active (OpenAI Fallback)',
      };
    }
    return {
      configured: false,
      provider: 'none' as const,
      model: openrouterModel,
      supportedLangs: SUPPORTED_LANGS,
      status: 'Awaiting OPENROUTER_API_KEY in api/.env',
    };
  }

  /**
   * Translates an array of strings into the target language bidirectionally.
   * If target is 'en' and input is Latvian -> outputs English.
   * If target is 'lv' and input is English -> outputs Latvian.
   * If input is already in target language -> outputs input.
   */
  async translateMany(texts: string[], targetLang: string): Promise<string[]> {
    if (!texts || texts.length === 0) return [];
    if (!TranslationService.isSupported(targetLang)) return texts;

    const result = [...texts];
    const missingIndexes: number[] = [];
    const missingTexts: string[] = [];

    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      if (this.passthrough(text)) {
        result[i] = text;
        continue;
      }
      const hash = this.key(targetLang, text);
      const cached = await this.cache.findOne({ where: { hash } }).catch(() => null);
      if (cached) {
        result[i] = cached.translated;
      } else {
        missingIndexes.push(i);
        missingTexts.push(text);
      }
    }

    if (missingTexts.length > 0) {
      const translated = await this.callAiAgent(missingTexts, targetLang).catch((err) => {
        this.logger.warn('AI Translation Agent notice: ' + (err instanceof Error ? err.message : String(err)));
        return null;
      });

      if (translated && translated.length === missingTexts.length) {
        for (let j = 0; j < missingTexts.length; j++) {
          const idx = missingIndexes[j];
          const value = translated[j] ?? missingTexts[j];
          result[idx] = value;
          const hash = this.key(targetLang, missingTexts[j]);
          await this.cache
            .save(this.cache.create({ hash, lang: targetLang, translated: value }))
            .catch(() => undefined);
        }
      }
    }

    return result;
  }

  /** Translates a single string */
  async translate(text: string, targetLang: string): Promise<string> {
    const [out] = await this.translateMany([text], targetLang);
    return out ?? text;
  }

  private async callAiAgent(texts: string[], targetLang: string): Promise<string[]> {
    const openrouterKey = this.config.get<string>('OPENROUTER_API_KEY')?.trim();
    const openaiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();

    if (!openrouterKey && !openaiKey) {
      // Graceful fallback when API key is not yet added in .env
      return texts;
    }

    const targetLangName = LANG_NAMES[targetLang] ?? targetLang;

    const systemPrompt = [
      'You are an expert bilingual translation AI agent for a modern wedding platform.',
      'Your job is seamless bidirectional translation between English (EN) and Latvian (LV).',
      'Target Language: ' + targetLangName + ' (' + targetLang.toUpperCase() + ').',
      '',
      'Instructions for each string in the input JSON array "t":',
      '1. If Target is "en":',
      '   - If input is in Latvian (or mixed), translate it warmly, naturally and accurately into English.',
      '   - If input is ALREADY in English, keep it EXACTLY as-is.',
      '2. If Target is "lv":',
      '   - If input is in English (or mixed), translate it warmly, naturally and accurately into authentic Latvian with correct diacritics and macrons (ā, č, ē, ģ, ī, ķ, ļ, ņ, š, ū, ž).',
      '   - If input is ALREADY in Latvian, keep it EXACTLY as-is.',
      '3. Preserve all names of people (e.g. Eleanor, Aija, Abhi, Jānis), brands, URLs, emails, phone numbers, and markdown formatting (**bold**, *italic*, headings, lists).',
      '4. Return strictly a JSON object: {"t": ["string1", "string2", ...]} matching the exact same length and order as input.',
    ].join('\n');

    let endpointUrl: string;
    let headers: Record<string, string>;
    let model: string;

    if (openrouterKey) {
      endpointUrl = 'https://openrouter.ai/api/v1/chat/completions';
      model = this.config.get<string>('OPENROUTER_MODEL', 'google/gemini-2.5-flash');
      const appUrl = this.config.get<string>('APP_URL', 'http://localhost:3000');
      headers = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + openrouterKey,
        'HTTP-Referer': appUrl,
        'X-Title': 'Svinamkopa Wedding AI Translation Agent',
      };
    } else {
      endpointUrl = 'https://api.openai.com/v1/chat/completions';
      model = this.config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
      headers = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + openaiKey,
      };
    }

    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: JSON.stringify({ t: texts }) },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error('AI Agent call failed (' + response.status + '): ' + errText.slice(0, 200));
    }

    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('Empty response from AI Agent');

    let parsed: { t?: unknown };
    try {
      parsed = JSON.parse(content);
    } catch {
      const cleaned = content.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '');
      parsed = JSON.parse(cleaned);
    }

    if (!Array.isArray(parsed?.t)) {
      throw new Error('Malformed AI Agent translation output');
    }

    return parsed.t.map((v) => (typeof v === 'string' ? v : String(v ?? '')));
  }
}
