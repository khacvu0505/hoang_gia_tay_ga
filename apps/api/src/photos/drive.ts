// Google Drive, view only: the Google Sheets of Nhập chấm công, and old photos that are still there. New photos come by Telegram. The key and the token are never logged or shown.
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';

const SHEET = 'application/vnd.google-apps.spreadsheet';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** A reason in plain words, safe to show on screen. */
export class DriveError extends Error {}
/** Google says the same for "not shared" and "does not exist". */
export class NotSharedError extends DriveError {}

@Injectable()
export class Drive {
  private token: { value: string; until: number } | null = null;

  get configured(): boolean {
    return Boolean(process.env.GOOGLE_DRIVE_KEY?.trim() || process.env.GOOGLE_DRIVE_KEY_FILE?.trim());
  }

  /** The address to share a sheet with. null = no usable key. */
  async account(): Promise<string | null> {
    if (!this.configured) return null;
    return (await this.key()).client_email;
  }

  /** The picture itself; null = it is no longer there. */
  async download(id: string): Promise<Buffer | null> {
    if (!/^[\w-]+$/.test(id)) throw new DriveError('Mã ảnh Drive không đúng.');
    const authorization = `Bearer ${await this.login()}`;
    const res = await this.ask(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: { authorization } });
    if (res.status === 404) return null;
    if (!res.ok) throw new DriveError(`Google Drive báo lỗi ${res.status}.`);
    try {
      return Buffer.from(await res.arrayBuffer());
    } catch {
      throw new DriveError('Tải ảnh từ Google Drive bị ngắt giữa chừng.');
    }
  }

  /** A Google Sheet as .xlsx, or an .xlsx / .csv file as it is. */
  async sheet(id: string, maxBytes: number): Promise<{ name: string; bytes: Buffer }> {
    if (!/^[\w-]+$/.test(id)) throw new DriveError('Mã file Drive không đúng.');
    const headers = { authorization: `Bearer ${await this.login()}` };
    const url = `https://www.googleapis.com/drive/v3/files/${id}`;
    const tooBig = new DriveError(`File lớn hơn ${Math.floor(maxBytes / 1024 / 1024)} MB.`);
    const about = await this.ask(`${url}?fields=name,mimeType,size&supportsAllDrives=true`, { headers });
    if (about.status === 404) throw new NotSharedError('Phần mềm chưa được xem file này.');
    if (!about.ok) throw this.failed(about.status);
    const { name, mimeType, size } = (await about.json()) as { name: string; mimeType: string; size?: string };
    const online = mimeType === SHEET;
    if (!online && mimeType !== XLSX && !/\.(xlsx|csv)$/i.test(name)) throw new DriveError('File này không phải bảng tính. Chỉ nhận Google Sheets, Excel (.xlsx) hoặc CSV.');
    if (Number(size ?? 0) > maxBytes && !online) throw tooBig;
    const res = await this.ask(online ? `${url}/export?mimeType=${encodeURIComponent(XLSX)}` : `${url}?alt=media&supportsAllDrives=true`, { headers });
    if (res.status === 403) {
      if ((await res.text()).includes('exportSizeLimitExceeded')) throw tooBig;
      throw new DriveError('Người chia sẻ không cho tải file này. Hãy nhờ họ cho phép người xem tải xuống.');
    }
    if (!res.ok) throw this.failed(res.status);
    let bytes: Buffer;
    try {
      bytes = Buffer.from(await res.arrayBuffer());
    } catch {
      throw new DriveError('Tải file từ Google Drive bị ngắt giữa chừng. Hãy thử lại.');
    }
    if (bytes.length > maxBytes) throw tooBig;
    return { name: online ? `${name}.xlsx` : name, bytes };
  }

  private failed(status: number): DriveError {
    if (status === 401) this.token = null;
    return new DriveError(`Google Drive báo lỗi ${status}.`);
  }

  private async login(now = Date.now()): Promise<string> {
    if (this.token && this.token.until > now) return this.token.value;
    if (!this.configured) throw new DriveError('Chưa nối Google Drive.');
    let assertion: string;
    try {
      const key = await this.key();
      const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const iat = Math.floor(now / 1000);
      const claim = { iss: key.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 };
      const body = `${part({ alg: 'RS256', typ: 'JWT' })}.${part(claim)}`;
      assertion = `${body}.${createSign('RSA-SHA256').update(body).sign(key.private_key, 'base64url')}`;
    } catch {
      throw new DriveError('Không đọc được file khóa Google Drive.');
    }
    const res = await this.ask('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    if (!res.ok) throw new DriveError('Google không nhận khóa. Khóa sai hoặc đã bị xoá.');
    const { access_token, expires_in } = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { value: access_token, until: now + (expires_in - 120) * 1000 };
    return access_token;
  }

  private async key(): Promise<{ client_email: string; private_key: string }> {
    try {
      // A hosted server has no place for a file: there the whole text of the file is the setting.
      const text = process.env.GOOGLE_DRIVE_KEY?.trim() || (await readFile(process.env.GOOGLE_DRIVE_KEY_FILE!.trim(), 'utf8'));
      const key = JSON.parse(text) as Record<string, unknown>;
      if (typeof key.client_email === 'string' && typeof key.private_key === 'string') return { client_email: key.client_email, private_key: key.private_key };
    } catch {
      // falls through: the raw error could show the path or part of the key
    }
    throw new DriveError('Không đọc được file khóa Google Drive.');
  }

  private async ask(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
    } catch {
      throw new DriveError('Không kết nối được với Google Drive.');
    }
  }
}
