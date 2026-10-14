import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FaqEntryEntity, SupportQuestionEntity } from '../../database/entities';
import { WeddingService } from '../wedding/wedding.service';
import { AnswerQuestionDto, AskQuestionDto } from './dto/chatbot.dto';

// The model is told to emit this exact token when it cannot answer from the
// provided wedding info, so we can forward the question to a human admin.
const FORWARD_TOKEN = 'FORWARD_TO_ADMIN';
const FORWARD_MESSAGE =
  'I do not have a confirmed answer for that yet, so I have forwarded your question to the wedding admin. They will reply soon.';

@Injectable()
export class ChatbotService {
  constructor(
    @InjectRepository(FaqEntryEntity) private readonly faqs: Repository<FaqEntryEntity>,
    @InjectRepository(SupportQuestionEntity) private readonly questions: Repository<SupportQuestionEntity>,
    private readonly config: ConfigService,
    private readonly wedding: WeddingService,
  ) {}

  async ask(dto: AskQuestionDto) {
    const apiKey = this.config.get<string>('OPENAI_API_KEY');

    // Preferred path: let the AI answer using live wedding info.
    if (apiKey) {
      const aiAnswer = await this.askAi(dto.question, apiKey).catch(() => null);
      if (aiAnswer && !aiAnswer.includes(FORWARD_TOKEN)) {
        return { answered: true, answer: aiAnswer };
      }
      if (aiAnswer && aiAnswer.includes(FORWARD_TOKEN)) {
        return this.forward(dto);
      }
      // aiAnswer === null -> AI unavailable, fall through to keyword matching.
    }

    // Fallback: keyword match against admin-managed FAQs only (no dummy data).
    const keywordAnswer = await this.keywordAnswer(dto.question);
    if (keywordAnswer) return { answered: true, answer: keywordAnswer };
    return this.forward(dto);
  }

  handoffs() {
    return this.questions.find({ order: { createdAt: 'DESC' } });
  }

  async answer(id: string, dto: AnswerQuestionDto) {
    const item = await this.questions.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Question not found');
    Object.assign(item, dto);
    return this.questions.save(item);
  }

  // --- internals -------------------------------------------------------------

  private async forward(dto: AskQuestionDto) {
    const handoff = await this.questions.save(this.questions.create(dto));
    return { answered: false, answer: FORWARD_MESSAGE, handoffId: handoff.id };
  }

  private async keywordAnswer(question: string): Promise<string | null> {
    // Only admin-managed FAQs are used — no hardcoded/dummy answers. Unknown
    // questions fall through to the admin handoff queue.
    const entries = await this.faqs.find({ where: { active: true } }).catch(() => []);
    const answers = Object.fromEntries(entries.map((entry) => [entry.keyword, entry.answer]));
    const lower = question.toLowerCase();
    const keyword = Object.keys(answers).find((key) => lower.includes(key));
    return keyword ? answers[keyword] : null;
  }

  /** Compact text snapshot of the wedding (same data the app/website show) so
   *  the AI grounds its answers in the real, current details. */
  private async buildContext(): Promise<string> {
    const [overview, events, family, faqEntries] = await Promise.all([
      this.wedding.overview(),
      this.wedding.events(),
      this.wedding.family(),
      this.faqs.find({ where: { active: true } }).catch(() => []),
    ]);

    const lines: string[] = [];
    const o = overview as unknown as Record<string, unknown>;
    lines.push(`Couple: ${o.brideName ?? 'Aija'} & ${o.groomName ?? 'Abhi'}`);
    if (o.weddingDate) lines.push(`Date: ${o.weddingDate}`);
    if (o.venueName) lines.push(`Venue: ${o.venueName}`);
    if (o.venueAddress) lines.push(`Address: ${o.venueAddress}`);
    if (o.mapUrl) lines.push(`Map: ${o.mapUrl}`);
    if (o.streamUrl) lines.push(`Live stream: ${o.streamUrl}`);
    if (o.giftUrl) lines.push(`Gift link: ${o.giftUrl}`);

    if (Array.isArray(events) && events.length) {
      lines.push('\nItinerary:');
      for (const e of events as unknown as Record<string, unknown>[]) {
        lines.push(`- ${e.title} | ${e.eventDate ?? ''} ${e.eventTime ?? ''} | ${e.venue ?? ''} | ${e.description ?? ''}`);
      }
    }

    if (Array.isArray(family) && family.length) {
      lines.push('\nFamily:');
      for (const m of family as unknown as Record<string, unknown>[]) {
        lines.push(`- ${m.name} (${m.relation}, ${m.side})`);
      }
    }

    if (faqEntries.length) {
      lines.push('\nFAQs:');
      for (const f of faqEntries) lines.push(`- ${f.keyword}: ${f.answer}`);
    }

    return lines.join('\n');
  }

  private async askAi(question: string, apiKey: string): Promise<string> {
    const context = await this.buildContext();
    const model = this.config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    const system = [
      'You are the friendly assistant for a wedding mobile app and website.',
      'Answer the guest using ONLY the wedding information provided below.',
      'Keep replies short (under 60 words), warm, and helpful.',
      `If the answer is not clearly contained in the information, reply with exactly: ${FORWARD_TOKEN}`,
      '',
      'WEDDING INFORMATION:',
      context,
    ].join('\n');

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 200,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: question },
        ],
      }),
    });

    if (!response.ok) throw new Error(`OpenAI request failed: ${response.status}`);
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('Empty AI response');
    return text;
  }
}
