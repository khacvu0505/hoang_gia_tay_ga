// Telegram Bot (core.telegram.org/bots/api). The token is part of every address, so an address or a raw error is never logged or shown.
import { Injectable } from '@nestjs/common';

const API = 'https://api.telegram.org';
/** How long one question for news may stay open, in seconds. */
const LISTEN_S = 25;
type Answer = { ok?: boolean; result?: unknown; error_code?: number; parameters?: { retry_after?: number } };
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null ? (v as Obj) : null);

/** `final`: Telegram refuses this very question. `waitMs`: Telegram asks to wait this long. `code`: what Telegram answered, 0 = it could not be reached. */
export class TelegramError extends Error {
  constructor(
    message: string,
    readonly final = false,
    readonly waitMs = 0,
    readonly code = 0,
  ) {
    super(message);
  }
}

/** ok = admin, member = without admin rights (may not see photos), out = removed. */
export type BotStatus = 'ok' | 'member' | 'out';
const botStatus = (member: unknown): BotStatus | null => {
  const m = obj(member);
  if (typeof m?.status !== 'string') return null;
  if (m.status === 'administrator' || m.status === 'creator') return 'ok';
  return m.status === 'left' || m.status === 'kicked' || (m.status === 'restricted' && m.is_member === false) ? 'out' : 'member';
};

export type News = { id: number; /** Only when it changed. */ bot: BotStatus | null; group: { chatId: string; title: string } | null; photo: { messageId: number; fileId: string; sentAt: Date } | null; movedTo: string | null };

/** What an update says about a group. Words, people and private chats are not looked at. */
export function readUpdate(update: unknown): News | null {
  const u = obj(update);
  if (!u || !Number.isSafeInteger(u.update_id)) return null;
  const nothing: News = { id: u.update_id as number, bot: null, group: null, photo: null, movedTo: null };
  const m = obj(u.message) ?? obj(u.my_chat_member);
  const chat = obj(m?.chat);
  if (!m || !chat || !Number.isSafeInteger(chat.id) || (chat.type !== 'group' && chat.type !== 'supergroup')) return nothing;
  const title = (typeof chat.title === 'string' ? chat.title.replaceAll('\0', '').trim().slice(0, 200) : '') || 'Nhóm không tên';
  const news: News = { ...nothing, bot: u.message ? null : botStatus(m.new_chat_member), group: { chatId: String(chat.id), title }, movedTo: Number.isSafeInteger(m.migrate_to_chat_id) ? String(m.migrate_to_chat_id) : null };
  // The same photo in several sizes, the largest last. Sent "as a file" it is a document with its full size.
  const doc = obj(m.document);
  const file = Array.isArray(m.photo) ? obj(m.photo.at(-1)) : typeof doc?.mime_type === 'string' && doc.mime_type.startsWith('image/') ? doc : null;
  if (typeof file?.file_id === 'string' && Number.isSafeInteger(m.message_id) && Number.isSafeInteger(m.date)) news.photo = { messageId: m.message_id as number, fileId: file.file_id, sentAt: new Date((m.date as number) * 1000) };
  return news;
}

@Injectable()
export class TelegramBot {
  get configured(): boolean {
    return Boolean(this.token);
  }
  private get token(): string | undefined {
    return process.env.TELEGRAM_BOT_TOKEN?.trim() || undefined;
  }

  /** Waits for news. Asking from `offset` on tells Telegram that everything before it is settled. */
  async updates(offset: number): Promise<unknown[]> {
    const r = await this.call('getUpdates', { offset, timeout: LISTEN_S, allowed_updates: ['message', 'my_chat_member'] }, (LISTEN_S + 15) * 1000);
    return Array.isArray(r) ? r : [];
  }

  /** null = not asked yet. */
  get username(): string | null {
    return this.self?.username ?? null;
  }
  private self: { id: number; username: string } | null = null;
  /** Our own bot: its name is what people type to add it to a group. */
  async me(): Promise<{ id: number; username: string }> {
    if (this.self) return this.self;
    const r = obj(await this.call('getMe', {}, 15_000));
    if (!Number.isSafeInteger(r?.id) || typeof r?.username !== 'string') throw new TelegramError('Telegram trả lời không đúng.');
    return (this.self = { id: r.id as number, username: r.username });
  }

  async status(chatId: string): Promise<BotStatus | null> {
    return botStatus(await this.call('getChatMember', { chat_id: chatId, user_id: (await this.me()).id }, 15_000));
  }

  async send(chatId: string, text: string): Promise<void> {
    await this.call('sendMessage', { chat_id: chatId, text }, 15_000);
  }

  async file(fileId: string): Promise<Buffer> {
    const path = obj(await this.call('getFile', { file_id: fileId }, 15_000))?.file_path;
    if (typeof path !== 'string') throw new TelegramError('Telegram không đưa được ảnh này.');
    try {
      const res = await fetch(`${API}/file/bot${this.token}/${path}`, { signal: AbortSignal.timeout(60_000) });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    } catch {
      // told below, without the address
    }
    throw new TelegramError('Không tải được ảnh từ Telegram.');
  }

  private async call(method: string, body: object, waitMs: number): Promise<unknown> {
    if (!this.token) throw new TelegramError('Chưa nối Telegram.');
    let a: Answer;
    let status: number;
    try {
      const res = await fetch(`${API}/bot${this.token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(waitMs) });
      status = res.status;
      a = (await res.json()) as Answer;
    } catch {
      throw new TelegramError('Không kết nối được với Telegram.');
    }
    if (a.ok) return a.result;
    const code = a.error_code ?? status;
    if (code === 401 || code === 404) throw new TelegramError('Mã bot Telegram (token) sai hoặc đã bị đổi.', false, 0, code);
    if (code === 409) throw new TelegramError('Bot Telegram này đang chạy ở một nơi khác. Mỗi nơi cần một bot riêng.', false, 0, code);
    if (code === 429) throw new TelegramError('Telegram báo gửi quá nhanh.', false, (a.parameters?.retry_after ?? 30) * 1000, code);
    throw new TelegramError(`Telegram báo lỗi ${code}.`, code === 400, 0, code);
  }
}
