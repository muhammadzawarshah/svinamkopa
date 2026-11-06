import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { ILike, In, Repository } from 'typeorm';
import { openRouterOptions } from '../../common/ai-chat';
import { TranslationEntryEntity } from '../../database/entities';

export const SUPPORTED_LANGS = ['en', 'lv'] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

const LANG_NAMES: Record<string, string> = { lv: 'Latvian', en: 'English' };

/** Letters only Latvian uses; text containing any of them is Latvian whatever the model says. */
const LATVIAN_CHARS = /[āčēģīķļņšūž]/i;

/** Longest text stored or sent to the AI in one piece. */
const MAX_SOURCE_LENGTH = 4000;

type AgentItem = { lang?: unknown; text?: unknown };

export type TranslationOrigin = 'ai' | 'admin';

/**
 * Fixed Latvian for the product's own words, so the same idea is always the
 * same word. Most mistakes the AI made were here: "credits never expire"
 * became "credits never run out", "reels" became "little rolls", "relive"
 * became "suffer through".
 */
const LV_GLOSSARY: [string, string][] = [
  ['wedding', 'kāzas'],
  ['couple (the bride and groom)', 'pāris / jaunlaulātie'],
  ['guest', 'viesis'],
  ['guest code / invitation code', 'viesu kods / ielūguma kods'],
  ['wedding planner / organizer / organiser', 'kāzu plānotājs / organizators'],
  ['package (what a customer buys)', 'pakete'],
  ['free trial', 'bezmaksas izmēģinājums'],
  ['credits (planner credits, 1 credit = 1 wedding)', 'kredītpunkti (never "kredīts", which means a bank loan)'],
  ['credits never expire', 'kredītpunktiem nav derīguma termiņa'],
  ['expire / expires', 'beidzas derīguma termiņš (not "beidzas" alone, which means "runs out")'],
  ['dashboard', 'vadības panelis'],
  ['workspace', 'darba vide'],
  ['memories', 'atmiņas'],
  ['feed (photo feed)', 'plūsma'],
  ['reels (short videos)', 'īsie video'],
  ['stories (short posts)', 'stāsti'],
  ['upload', 'augšupielādēt'],
  ['relive (memories)', 'izdzīvot vēlreiz / atcerēties vēlreiz (never "pārdzīvot", which means to suffer or worry)'],
  ['angle (point of view of a photo)', 'skatpunkts (not "leņķis", a geometric angle)'],
  ['enquiry / lead (a possible client)', 'pieprasījums'],
  ['pipeline (enquiry board)', 'pieprasījumu plūsma'],
  ['proposal (business offer to a client)', 'piedāvājums (only use "bildinājums" for a marriage proposal)'],
  ['booked (client or vendor confirmed)', 'rezervēts'],
  ['lost (enquiry that did not become a client)', 'zaudēts'],
  ['vendor / supplier', 'pakalpojumu sniedzējs'],
  ['venue', 'norises vieta'],
  ['itinerary / schedule', 'programma'],
  ['RSVP', 'dalības apstiprinājums'],
  ['plus-one', 'pavadonis'],
  ['seating / table plan', 'sēdvietu plāns'],
  ['deposit', 'avanss'],
  ['balance due', 'atlikusī summa'],
  ['invoice', 'rēķins'],
  ['checkout / payment', 'apmaksa'],
  ['sign in', 'pierakstīties'],
  ['sign up / create an account', 'reģistrēties / izveidot kontu'],
  ['live stream', 'tiešraide'],
];

/** Names that stay exactly as they are in every language. */
const KEEP_AS_IS = ['Svinamkopa', 'Early Birds', 'Studio', 'Agency', 'Stripe', 'PayPal', 'Google', 'Apple', 'iPhone', 'Android'];

/**
 * Translation between English and Latvian through OpenRouter (or OpenAI).
 *
 * Every result is stored in `translation_entries` with its source text, so a
 * super admin can review it. A row a super admin has corrected is used as-is
 * and is never sent to the AI again.
 */
@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);

  constructor(
    @InjectRepository(TranslationEntryEntity)
    private readonly entries: Repository<TranslationEntryEntity>,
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
    if (s.length > MAX_SOURCE_LENGTH) return true;
    if (/^https?:\/\//i.test(s)) return true;
    if (/^[\d\s.,:/–—\-+@#*()_\[\]]+$/.test(s)) return true;
    return false;
  }

  private model() {
    return this.config.get<string>('TRANSLATION_MODEL')?.trim()
      || this.config.get<string>('OPENROUTER_MODEL', 'google/gemini-2.5-flash');
  }

  getStatus() {
    const openrouterKey = this.config.get<string>('OPENROUTER_API_KEY')?.trim();
    const openaiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    const openaiModel = this.config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    if (openrouterKey) {
      return { configured: true, provider: 'openrouter' as const, model: this.model(), supportedLangs: SUPPORTED_LANGS, status: 'Active (OpenRouter AI Agent)' };
    }
    if (openaiKey) {
      return { configured: true, provider: 'openai' as const, model: openaiModel, supportedLangs: SUPPORTED_LANGS, status: 'Active (OpenAI Fallback)' };
    }
    return { configured: false, provider: 'none' as const, model: this.model(), supportedLangs: SUPPORTED_LANGS, status: 'Awaiting OPENROUTER_API_KEY in api/.env' };
  }

  /**
   * Translates strings into `targetLang`. Text already in that language is
   * returned unchanged. `context` is a short hint about where the text is
   * shown (for example the page address), used only for new translations.
   */
  async translateMany(texts: string[], targetLang: string, context?: string): Promise<string[]> {
    if (!texts || texts.length === 0) return [];
    if (!TranslationService.isSupported(targetLang)) return texts;

    const result = [...texts];
    const lookup = new Map<string, number[]>();
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      if (typeof text !== 'string' || this.passthrough(text) || (targetLang === 'lv' && LATVIAN_CHARS.test(text))) continue;
      const hash = this.key(targetLang, text);
      lookup.set(hash, [...(lookup.get(hash) ?? []), i]);
    }
    if (!lookup.size) return result;

    const stored = await this.entries
      .find({ where: { hash: In([...lookup.keys()]) } })
      .catch(() => [] as TranslationEntryEntity[]);
    for (const row of stored) {
      for (const i of lookup.get(row.hash) ?? []) result[i] = this.keepSpacing(texts[i], row.translated);
      lookup.delete(row.hash);
    }
    if (!lookup.size) return result;

    const missing = [...lookup.entries()].map(([hash, indexes]) => ({ hash, indexes, text: texts[indexes[0]].trim() }));
    const translated = await this.callAiAgent(missing.map((m) => m.text), targetLang, context).catch((err) => {
      this.logger.warn('AI Translation Agent notice: ' + (err instanceof Error ? err.message : String(err)));
      return null;
    });
    if (!translated || translated.length !== missing.length) return result;

    for (let j = 0; j < missing.length; j++) {
      const { hash, indexes, text } = missing[j];
      const value = translated[j] ?? text;
      for (const i of indexes) result[i] = this.keepSpacing(texts[i], value);
      // An admin row written meanwhile wins: orIgnore never replaces an existing row.
      await this.entries
        .createQueryBuilder()
        .insert()
        .into(TranslationEntryEntity)
        .values({ hash, lang: targetLang, source: text, translated: value, origin: 'ai', updatedBy: null })
        .orIgnore()
        .execute()
        .catch(() => undefined);
    }
    return result;
  }

  async translate(text: string, targetLang: string, context?: string): Promise<string> {
    const [out] = await this.translateMany([text], targetLang, context);
    return out ?? text;
  }

  /** Leading/trailing spaces of the original are kept around the translation. */
  private keepSpacing(original: string, translated: string) {
    const lead = original.match(/^\s*/)?.[0] ?? '';
    const trail = original.match(/\s*$/)?.[0] ?? '';
    return lead + translated.trim() + trail;
  }

  // ---- Super admin review ---------------------------------------------------

  async list(options: { lang: string; search?: string; origin?: string; page?: number; pageSize?: number }) {
    if (!TranslationService.isSupported(options.lang)) throw new BadRequestException('Unsupported language');
    const pageSize = Math.min(Math.max(options.pageSize ?? 50, 1), 200);
    const page = Math.max(options.page ?? 1, 1);
    const base: Record<string, unknown> = { lang: options.lang };
    if (options.origin === 'ai' || options.origin === 'admin') base.origin = options.origin;
    const search = options.search?.trim();
    const where = search
      ? [{ ...base, source: ILike(`%${search}%`) }, { ...base, translated: ILike(`%${search}%`) }]
      : base;
    const [rows, total] = await this.entries.findAndCount({
      where,
      order: { updatedAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    const corrected = await this.entries.count({ where: { lang: options.lang, origin: 'admin' } });
    return { rows: rows.map((row) => this.view(row)), total, page, pageSize, corrected };
  }

  /** Sets the correct translation of `source`, creating the row if the AI never saw it. */
  async correct(lang: string, source: string, translated: string, adminEmail: string) {
    if (!TranslationService.isSupported(lang)) throw new BadRequestException('Unsupported language');
    const text = (source ?? '').trim();
    const value = (translated ?? '').trim();
    if (!text || !value) throw new BadRequestException('Enter both the original text and the correct translation');
    if (text.length > MAX_SOURCE_LENGTH || value.length > MAX_SOURCE_LENGTH) throw new BadRequestException('Text is too long');
    const hash = this.key(lang, text);
    await this.entries.upsert(
      { hash, lang, source: text, translated: value, origin: 'admin', updatedBy: adminEmail },
      ['hash'],
    );
    return this.view(await this.entries.findOneByOrFail({ hash }));
  }

  async update(hash: string, translated: string, adminEmail: string) {
    const row = await this.entries.findOneBy({ hash });
    if (!row) throw new NotFoundException('Translation not found');
    const value = (translated ?? '').trim();
    if (!value) throw new BadRequestException('Enter the correct translation');
    if (value.length > MAX_SOURCE_LENGTH) throw new BadRequestException('Text is too long');
    await this.entries.update({ hash }, { translated: value, origin: 'admin', updatedBy: adminEmail });
    return this.view(await this.entries.findOneByOrFail({ hash }));
  }

  /** Throws away the stored text and asks the AI again (also undoes a correction). */
  async retranslate(hash: string) {
    const row = await this.entries.findOneBy({ hash });
    if (!row) throw new NotFoundException('Translation not found');
    await this.entries.delete({ hash });
    await this.translate(row.source, row.lang);
    const fresh = await this.entries.findOneBy({ hash });
    if (!fresh) throw new BadRequestException('The AI could not translate this text right now. Please try again.');
    return this.view(fresh);
  }

  async remove(hash: string) {
    await this.entries.delete({ hash });
    return { ok: true };
  }

  /** Every super admin correction for a language, for the website to apply on top of its own text. */
  async corrections(lang: string): Promise<Record<string, string>> {
    if (!TranslationService.isSupported(lang)) return {};
    const rows = await this.entries.find({ where: { lang, origin: 'admin' }, select: { source: true, translated: true } });
    return Object.fromEntries(rows.map((row) => [row.source, row.translated]));
  }

  private view(row: TranslationEntryEntity) {
    return {
      hash: row.hash,
      lang: row.lang,
      source: row.source,
      translated: row.translated,
      origin: row.origin as TranslationOrigin,
      updatedBy: row.updatedBy,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  // ---- AI -------------------------------------------------------------------

  private systemPrompt(targetLang: string, context?: string) {
    const target = LANG_NAMES[targetLang] ?? targetLang;
    const lines = [
      'You translate the user interface and content of Svinamkopa, a wedding platform used in Latvia.',
      'It has a public website, a dashboard for couples, a workspace for professional wedding planners, and pages for wedding guests.',
      `Target language: ${target} (${targetLang.toUpperCase()}).`,
      context ? `Where this text is shown: ${context.slice(0, 200)}` : '',
      '',
      'The input array "t" holds separate pieces of text from the same screen, in the order they appear. Use the neighbouring pieces to understand what each one means.',
      'Many pieces are short: buttons, menu items, column headings, status labels. Translate them as such labels, not as words in a sentence.',
      '',
      'Rules:',
      '1. Translate the MEANING, not word by word. A Latvian speaker must understand exactly what the English says, with the same tone. Do not add, drop or soften information.',
      '2. Use natural, modern Latvian as used in Latvian websites and apps. Buttons and actions use the infinitive ("Saglabāt", "Pievienot viesi"). Address the reader politely in the plural ("jūs", "Jūsu").',
      '3. Idioms and marketing lines: find the Latvian phrase with the same meaning and feeling. Never translate an idiom literally.',
      '4. Keep numbers, prices, dates, times, emails, URLs, emoji and formatting (**bold**, *italic*, line breaks, lists) exactly as they are.',
      `5. Keep these names exactly as written: ${KEEP_AS_IS.join(', ')}. Keep people's names exactly as written (e.g. Aija, Abhi, Jānis).`,
      '6. If a piece is already in the target language, return it exactly as it is.',
    ];
    if (targetLang === 'lv') {
      lines.push(
        '7. Use correct Latvian grammar, cases and diacritics (ā, č, ē, ģ, ī, ķ, ļ, ņ, š, ū, ž).',
        '8. Always use these terms:',
        ...LV_GLOSSARY.map(([en, lv]) => `   - ${en} → ${lv}`),
      );
    }
    lines.push(
      '',
      'Return only JSON: {"t": [{"lang": "en" | "lv", "text": "..."}]} with one item per input, same order and length.',
      '"lang" is the language the INPUT piece is written in; "text" is the result.',
    );
    return lines.filter((line, i) => line !== '' || lines[i - 1] !== '').join('\n');
  }

  /** Null when no AI provider is configured, so nothing untranslated gets stored. */
  private async callAiAgent(texts: string[], targetLang: string, context?: string): Promise<string[] | null> {
    const openrouterKey = this.config.get<string>('OPENROUTER_API_KEY')?.trim();
    const openaiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    if (!openrouterKey && !openaiKey) return null;

    let endpointUrl: string;
    let headers: Record<string, string>;
    let routing: Record<string, unknown>;
    if (openrouterKey) {
      endpointUrl = 'https://openrouter.ai/api/v1/chat/completions';
      const base = openRouterOptions(this.config);
      const model = this.model();
      routing = {
        model,
        models: [model, ...base.models.filter((id) => id !== model)],
        // Translation is stored once and shown many times, so a little more thought is worth it.
        reasoning: { effort: 'medium', exclude: true },
      };
      headers = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + openrouterKey,
        'HTTP-Referer': this.config.get<string>('APP_URL', 'http://localhost:3000'),
        'X-Title': 'Svinamkopa Wedding AI Translation Agent',
      };
    } else {
      endpointUrl = 'https://api.openai.com/v1/chat/completions';
      routing = { model: this.config.get<string>('OPENAI_MODEL', 'gpt-4o-mini') };
      headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + openaiKey };
    }

    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        ...routing,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: this.systemPrompt(targetLang, context) },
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
      parsed = JSON.parse(content.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, ''));
    }
    if (!Array.isArray(parsed?.t) || parsed.t.length !== texts.length) {
      throw new Error('Malformed AI Agent translation output');
    }

    // The model reports each input's language; the decision to keep or replace is
    // made here, so a slip by the model cannot turn a Latvian page partly English.
    return parsed.t.map((item: string | AgentItem, i) => {
      const input = texts[i] ?? '';
      if (typeof item === 'string') return item;
      const text = typeof item?.text === 'string' && item.text.trim() ? item.text : input;
      const sourceLang = LATVIAN_CHARS.test(input) ? 'lv' : item?.lang;
      return sourceLang === targetLang ? input : text;
    });
  }
}
