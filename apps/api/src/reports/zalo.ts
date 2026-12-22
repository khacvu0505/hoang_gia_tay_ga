// Zalo Bot (bot.zaloplatforms.com/docs). The token is part of the address, so an address or a raw error is never logged or shown.
import { Injectable } from '@nestjs/common';

const API = 'https://bot-api.zaloplatforms.com';
type Answer = { ok?: boolean; result?: unknown; error_code?: number };
export type ZaloMessage = { chatId: string; name: string; text: string };

const WHY: Record<number, string> = {
  401: 'mã bot (token) sai hoặc hết hạn',
  410: 'không còn cuộc trò chuyện với bot',
  422: 'Zalo chưa cho bot nhắn, người này cần nhắn cho bot một tin trước',
  429: 'đã hết số tin của tháng',
};

/** A message from a person, out of a webhook call or a getUpdates result. null = something else (a picture, a group, …). */
export function readMessage(event: unknown): ZaloMessage | null {
  const m = (event as { message?: { chat?: { id?: unknown; chat_type?: unknown }; from?: { display_name?: unknown }; text?: unknown } } | null)?.message;
  if (typeof m?.chat?.id !== 'string' || typeof m.text !== 'string' || m.chat.chat_type === 'GROUP') return null;
  const name = typeof m.from?.display_name === 'string' ? m.from.display_name.trim().slice(0, 120) : '';
  return { chatId: m.chat.id, name: name || 'Không rõ tên', text: m.text };
}

@Injectable()
export class ZaloBot {
  private name: { value: string; until: number } | null = null;

  get configured(): boolean {
    return Boolean(process.env.ZALO_BOT_TOKEN?.trim());
  }

  /** Is the bot usable, and what is it called? Asked again every 10 minutes at most. */
  async status(now = Date.now()): Promise<{ ready: boolean; botName: string | null; problem: string | null }> {
    if (!this.configured) return { ready: false, botName: null, problem: null };
    if (!this.name || this.name.until < now) {
      const r = await this.call('getMe', {}, 5_000);
      if (r.why) return { ready: false, botName: null, problem: r.why };
      const account = (r.result as { account_name?: string } | undefined)?.account_name;
      this.name = { value: process.env.ZALO_BOT_NAME?.trim() || account || 'của công ty', until: now + 600_000 };
    }
    return { ready: true, botName: this.name.value, problem: null };
  }

  /** null = sent; otherwise the reason in plain words. */
  async send(chatId: string, text: string): Promise<string | null> {
    return (await this.call('sendMessage', { chat_id: chatId, text }, 15_000)).why;
  }

  /** Waits up to 20 seconds for one message. Only for a local machine: does not work while a webhook is registered. */
  async nextMessage(): Promise<ZaloMessage | null> {
    const r = await this.call('getUpdates', { timeout: '20' }, 30_000);
    return r.why ? null : readMessage(r.result);
  }

  private async call(method: string, body: object, waitMs: number): Promise<{ why: string | null; result?: unknown }> {
    if (!this.configured) return { why: 'chưa nối Zalo' };
    try {
      const res = await fetch(`${API}/bot${process.env.ZALO_BOT_TOKEN!.trim()}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(waitMs),
      });
      const a = (await res.json()) as Answer;
      if (a.ok) return { why: null, result: a.result };
      const code = a.error_code ?? res.status;
      return { why: WHY[code] ?? `Zalo báo lỗi ${code}` };
    } catch {
      return { why: 'không kết nối được với Zalo' };
    }
  }
}
