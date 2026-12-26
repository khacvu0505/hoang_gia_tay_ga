// A pasted Google link → the file behind it, as if somebody had chosen it. Nothing is saved.
// Only the id is taken out of the link: the server never opens an address somebody typed. See plans/2026-12-26-upload-from-link.md
import { BadRequestException } from '@nestjs/common';
import { DriveError, NotSharedError, type Drive } from '../photos/drive.js';

export type LinkedFile = { name: string; /** base64 */ data: string };

export function sheetIdOf(body: unknown): string {
  const link = (body as { link?: unknown } | null | undefined)?.link;
  const text = typeof link === 'string' ? link.trim().replace(/^(?!https?:\/\/)/i, 'https://') : '';
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new BadRequestException('Đây không phải link. Hãy mở bảng công trên Google rồi copy link.');
  }
  const [host, path] = [url.hostname.toLowerCase(), url.pathname];
  if (host !== 'docs.google.com' && host !== 'drive.google.com') throw new BadRequestException('Chỉ nhận link Google Sheets hoặc Google Drive. File ở nơi khác thì hãy tải về rồi chọn file.');
  if (/\/folders\//.test(path)) throw new BadRequestException('Đây là link thư mục. Hãy mở đúng file bảng công rồi copy link của file đó.');
  if (/\/d\/e\//.test(path)) throw new BadRequestException('Link này là bản xuất bản lên web, không đọc được. Hãy mở bảng công rồi bấm Chia sẻ, Sao chép đường liên kết.');
  const id = /\/(?:spreadsheets|file)(?:\/u\/\d+)?\/d\/([\w-]{10,100})(?:\/|$)/.exec(path)?.[1] ?? (/^\/(?:open|uc)$/.test(path) ? /^[\w-]{10,100}$/.exec(url.searchParams.get('id') ?? '')?.[0] : undefined);
  if (!id) throw new BadRequestException('Link này không phải bảng tính. Hãy mở bảng công trên Google Sheets rồi copy link.');
  return id;
}

export async function readLink(drive: Pick<Drive, 'sheet'>, body: unknown, maxBytes: number): Promise<LinkedFile> {
  const id = sheetIdOf(body);
  try {
    const { name, bytes } = await drive.sheet(id, maxBytes);
    return { name, data: bytes.toString('base64') };
  } catch (e) {
    if (e instanceof NotSharedError) throw new BadRequestException({ message: e.message, reason: 'not_shared' });
    if (e instanceof DriveError) throw new BadRequestException(e.message);
    throw e;
  }
}
