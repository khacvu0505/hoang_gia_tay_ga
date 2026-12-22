// Reads one photo with an OpenAI model. Photos show customers' phones and plates, so nothing is sent unless the owner set a key.
// Everything about the provider is in this file, so it can be swapped. Raw errors are never shown: they can hold part of the key.
import { Injectable } from '@nestjs/common';
import type { PhotoKind } from '../generated/prisma/client.js';

export const MODEL = 'gpt-6.2-sol'; // best of four in the trial of 22/12, see the plan
/** USD per 1 million tokens, in and out, read directly (developers.openai.com/api/docs/pricing, 22/12/2026). */
const PRICE: Record<string, [number, number]> = { 'gpt-6.2-sol': [2, 10] };
export const costUsd = (model: string, tokensIn: number, tokensOut: number) => {
  const [i, o] = PRICE[model] ?? [10, 50]; // an unknown model counts as expensive, so the limit is never passed unseen
  return (tokensIn * i + tokensOut * o) / 1e6;
};

const READABLE = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 20 * 1024 * 1024;

const S = { type: ['string', 'null'] };
const N = { type: ['integer', 'null'] };
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const list = (items: unknown) => ({ type: 'array', items });
const UNCLEAR = list({ type: 'string' });
const SCHEMA: Record<PhotoKind, object> = {
  so_thu: obj({
    date: S,
    lines: list(obj({ row: N, code: S, plate: S, bike: S, service: S, is_bill: { type: 'boolean' }, phone: S, cash: N, transfer: N, unclear: UNCLEAR })),
    written_cash_total: N,
    written_transfer_total: N,
    written_income_total: N,
    written_expense_total: N,
  }),
  hoa_don: obj({ serial: S, date: S, plate: S, bike: S, phone: S, customer_name: S, items: list(obj({ work: S, amount: N })), written_total: N, notes: S, unclear: UNCLEAR }),
};
// The wording used in the trial. A change here means the trial has to be run again.
const RULES =
  'Copy exactly what is written; never guess or correct. If a character cannot be read, set the field to null and name the field in "unclear". Amounts are in thousand dong: copy the number as written, "11.299" = 11299. Keep phone and plate digits exactly, without spaces. Dates as YYYY-MM-DD.';
const PROMPT: Record<PhotoKind, string> = {
  so_thu: `This photo is one day of a Vietnamese motorbike shop's handwritten income book (SỔ THU). It may be rotated. Return every written row. TM = cash, CK = bank transfer. "code" is what is written in the NGÀY column. is_bill = the service column says "Bill". Totals are written under the table (Tổng thu, Tổng chi). ${RULES}`,
  hoa_don: `This photo is a Vietnamese motorbike shop's handwritten repair bill. "serial" is the printed number at the bottom left. The "Tên" line often holds the phone; a name may be under it. When a bracket joins several rows to one amount, return one item with the works joined by "; ". A slashed 0 means free = 0. Text under "Ghi chú" goes to notes, not items. ${RULES}`,
};

/** Nothing can be read until someone acts (wrong key, no credit): stop the whole run and do not blame the photo. */
export class ReaderStop extends Error {}
/** The provider is away for a moment: try the photo again at the next scan, it is not the photo's fault. */
export class ReaderAgain extends Error {}
export type Reading = { payload: object | null; error: string | null; tokensIn: number; tokensOut: number };
type Answer = { status?: string; usage?: { input_tokens?: number; output_tokens?: number }; output?: { content?: { type: string; text?: string }[] }[] };

@Injectable()
export class Reader {
  get configured(): boolean {
    return Boolean(process.env.OPENAI_API_KEY?.trim());
  }

  async read(kind: PhotoKind, mimeType: string, image: Buffer): Promise<Reading> {
    if (!this.configured) throw new ReaderStop('Chưa có khóa OpenAI.');
    const failed = (error: string, u?: Answer['usage']): Reading => ({ payload: null, error, tokensIn: u?.input_tokens ?? 0, tokensOut: u?.output_tokens ?? 0 });
    if (!READABLE.includes(mimeType)) return failed(`Ảnh dạng ${mimeType.replace('image/', '').toUpperCase()} chưa đọc được, cần gửi ảnh JPG.`);
    if (image.length > MAX_BYTES) return failed('Ảnh quá lớn (trên 20 MB).');
    let res: Response;
    let body: Answer;
    try {
      res = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY!.trim()}`, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(180_000),
        body: JSON.stringify({
          model: MODEL,
          store: false,
          max_output_tokens: 12_000,
          text: { format: { type: 'json_schema', name: kind, strict: true, schema: SCHEMA[kind] } },
          input: [{ role: 'user', content: [{ type: 'input_text', text: PROMPT[kind] }, { type: 'input_image', image_url: `data:${mimeType};base64,${image.toString('base64')}`, detail: 'original' }] }],
        }),
      });
      body = (await res.json()) as Answer;
    } catch {
      throw new ReaderAgain('Không nhận được trả lời từ OpenAI.');
    }
    if (res.status === 401 || res.status === 403) throw new ReaderStop('OpenAI không nhận khóa. Khóa sai hoặc không có quyền.');
    if (res.status === 429) throw new ReaderStop('Tài khoản OpenAI hết tiền hoặc đang bị giới hạn lượt gọi.');
    if (res.status >= 500) throw new ReaderAgain('OpenAI đang gặp sự cố.');
    if (!res.ok) return failed(`OpenAI báo lỗi ${res.status}.`);
    const text = body.output?.flatMap((o) => o.content ?? []).find((c) => c.type === 'output_text')?.text;
    if (body.status !== 'completed' || !text) return failed('OpenAI không đọc hết được ảnh này.', body.usage);
    try {
      return { ...failed('', body.usage), payload: JSON.parse(text) as object, error: null };
    } catch {
      return failed('OpenAI trả lời sai định dạng.', body.usage);
    }
  }
}
