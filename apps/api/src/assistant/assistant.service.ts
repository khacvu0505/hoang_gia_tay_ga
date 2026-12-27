import { BadRequestException, HttpException, Injectable, Logger } from '@nestjs/common';
import { costUsd } from '../photos/reader.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { vnToday } from '../sales/sales.service.js';
import { Ai, AUDIO, LISTEN_MODEL, type Message } from './ai.js';
import { answer } from './answer.js';
import type { Chart } from './chart.js';
import { STAFF } from './check.js';
import { Facts } from './facts.js';
import { asWritten } from './spoken.js';
import { address } from './words.js';

const DEFAULT_LIMIT_USD = 5;
const MAX_QUESTION = 500;
const MAX_TEXT = 3_000;
const MAX_BEFORE = 6; // three questions with their answers, for "còn CN10 thì sao?"

export type Reply = { text: string; pages: string[]; people: Record<string, { id: number; name: string }>; chart?: Chart };

/** Body { question, before?: [{ role, content }] }. */
export function parseAsk(body: unknown): Message[] {
  const { question, before } = (body ?? {}) as { question?: unknown; before?: unknown };
  const q = typeof question === 'string' ? question.trim() : '';
  if (!q) throw new BadRequestException('Hãy viết câu hỏi.');
  if (q.length > MAX_QUESTION) throw new BadRequestException(`Câu hỏi dài quá, tối đa ${MAX_QUESTION} chữ cái.`);
  const old = (Array.isArray(before) ? (before as unknown[]) : []).slice(-MAX_BEFORE).map((m): Message => {
    const { role, content } = (m ?? {}) as Partial<Record<keyof Message, unknown>>;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string' || !content || content.length > MAX_TEXT) throw new BadRequestException('Nội dung trò chuyện không đúng.');
    return { role, content };
  });
  return [...old, { role: 'user', content: q }];
}

@Injectable()
export class AssistantService {
  private readonly log = new Logger('Assistant');
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: Ai,
    private readonly facts: Facts,
  ) {}

  get limitUsd(): number {
    const text = process.env.ASSISTANT_LIMIT_USD?.trim();
    if (!text) return DEFAULT_LIMIT_USD;
    const n = Number(text);
    return Number.isFinite(n) && n > 0 ? n : 0; // a typing mistake must not mean "no limit"
  }

  /** For the button: hidden without a key, with a limit of 0, and on a machine that has not run the migration yet. */
  async status(): Promise<{ on: boolean }> {
    if (!this.ai.configured || this.limitUsd === 0) return { on: false };
    return this.spentUsd().then(
      () => ({ on: true }),
      () => ({ on: false }),
    );
  }

  async ask(userId: number, messages: Message[]): Promise<Reply> {
    await this.mayUse();
    const a = await answer(this.ai, this.facts, messages, ({ tokensIn, tokensOut }) => this.prisma.assistantUse.create({ data: { userId, model: this.ai.model, tokensIn, tokensOut } }));
    // Not the question or the answer: they can hold names. Which numbers were refused is enough to look into it.
    if (!a.sure) this.log.warn(`No sure answer (asked: ${a.called.join(', ') || 'nothing'}; not in the data: ${a.strange.join(', ') || '-'})`);
    return { text: a.text, pages: a.pages, people: await this.people(a), chart: a.chart };
  }

  /** The words of a recording, for the text box. The recording is not kept: no file, no DB, no log. */
  async listen(userId: number, file: { buffer: Buffer; mimetype: string }): Promise<{ text: string }> {
    const type = file.mimetype.split(';')[0].trim();
    if (!(type in AUDIO) || !file.buffer.length) throw new BadRequestException('Không nghe được bản ghi âm này. Anh/chị thử lại, hoặc gõ câu hỏi.');
    await this.mayUse();
    const streets = [...new Set((await this.facts.branches()).map((b) => address(b.name).replace(/^\d+\S*\s+/, '')))];
    const { text, seconds } = await this.ai.hear(file.buffer, type, streets);
    await this.prisma.assistantUse.create({ data: { userId, model: LISTEN_MODEL, tokensIn: seconds, tokensOut: 0 } }); // seconds, see PRICE
    return { text: asWritten(text, streets).slice(0, MAX_QUESTION) };
  }

  private async mayUse(): Promise<void> {
    if (!this.ai.configured || this.limitUsd === 0) throw new HttpException('Trợ lý chưa được bật.', 503);
    if ((await this.spentUsd()) >= this.limitUsd) throw new HttpException('Trợ lý đã dùng hết mức chi của tháng này. Hãy xem số trên các trang.', 429);
  }

  /** Names for the codes in an answer and its chart, looked up here so they never go to the AI. */
  private async people({ text, chart }: { text: string; chart?: Chart }): Promise<Reply['people']> {
    const drawn = chart?.kind === 'list' && chart.of === 'staff' ? chart.rows.map((r) => r.code) : [];
    const codes = [...new Set([...(text.match(STAFF) ?? []).map((c) => c.slice(1)), ...drawn])];
    if (!codes.length) return {};
    const staff = await this.prisma.staff.findMany({ where: { code: { in: codes } }, select: { id: true, code: true, name: true } });
    return Object.fromEntries(staff.map(({ id, code, name }) => [code, { id, name }]));
  }

  private async spentUsd(): Promise<number> {
    const since = new Date(`${vnToday().slice(0, 7)}-01T00:00:00+07:00`);
    const used = await this.prisma.assistantUse.groupBy({ by: ['model'], where: { askedAt: { gte: since } }, _sum: { tokensIn: true, tokensOut: true } });
    return used.reduce((t, u) => t + costUsd(u.model, u._sum.tokensIn ?? 0, u._sum.tokensOut ?? 0), 0);
  }
}
