// Google Drive with a pretend Google. Nothing leaves this machine.
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Drive, NotSharedError } from './drive.js';

describe('Drive', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'drive-'));
  beforeAll(() => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    writeFileSync(join(tmp, 'key.json'), JSON.stringify({ client_email: 'x@example.com', private_key: privateKey }));
  });
  beforeEach(() => (vi.stubEnv('GOOGLE_DRIVE_KEY', ''), vi.stubEnv('GOOGLE_DRIVE_KEY_FILE', join(tmp, 'key.json'))));
  afterEach(() => (vi.unstubAllEnvs(), vi.unstubAllGlobals()));
  afterAll(() => rmSync(tmp, { recursive: true }));
  const google = (...pages: Response[]) => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/token')) return Response.json({ access_token: 't', expires_in: 3600 });
      urls.push(url);
      return pages.shift()!;
    });
    return urls;
  };

  it('a Google Sheet comes as .xlsx, an Excel file as it is', async () => {
    const urls = google(Response.json({ name: 'Bảng công', mimeType: 'application/vnd.google-apps.spreadsheet' }), new Response('abc'), Response.json({ name: 'T10.xlsx', mimeType: 'application/octet-stream', size: '3' }), new Response('def'));
    expect(await new Drive().sheet('abc', 1_048_576)).toEqual({ name: 'Bảng công.xlsx', bytes: Buffer.from('abc') });
    expect(urls[1]).toContain('/files/abc/export?mimeType=application%2Fvnd.openxml');
    expect((await new Drive().sheet('abc', 1_048_576)).name).toBe('T10.xlsx');
    expect(urls[3]).toContain('alt=media');
  });
  it('a sheet that cannot be read: not shared, another kind of file, too big, download switched off', async () => {
    const read = (...answers: Response[]) => (google(...answers), new Drive().sheet('abc', 1_048_576));
    const online = () => Response.json({ name: 'x', mimeType: 'application/vnd.google-apps.spreadsheet' });
    await expect(read(new Response('{}', { status: 404 }))).rejects.toBeInstanceOf(NotSharedError);
    await expect(read(Response.json({ name: 'anh.jpg', mimeType: 'image/jpeg' }))).rejects.toThrow('không phải bảng tính');
    await expect(read(Response.json({ name: 'a.xlsx', mimeType: 'x', size: '1048577' }))).rejects.toThrow('lớn hơn 1 MB');
    await expect(read(online(), new Response('exportSizeLimitExceeded', { status: 403 }))).rejects.toThrow('lớn hơn 1 MB');
    await expect(read(online(), new Response('cannotExportFile', { status: 403 }))).rejects.toThrow('không cho tải');
    await expect(read(online(), new Response(Buffer.alloc(1_048_577)))).rejects.toThrow('lớn hơn 1 MB');
  });
  it('a hosted server has the text of the key as a setting, no file', async () => {
    vi.stubEnv('GOOGLE_DRIVE_KEY', readFileSync(join(tmp, 'key.json'), 'utf8'));
    vi.stubEnv('GOOGLE_DRIVE_KEY_FILE', '');
    google(new Response('abc'));
    expect(new Drive().configured).toBe(true);
    expect(await new Drive().account()).toBe('x@example.com');
    await expect(new Drive().download('photo')).resolves.toEqual(Buffer.from('abc'));
    vi.stubEnv('GOOGLE_DRIVE_KEY', '{"client_email": cut off');
    await expect(new Drive().download('photo')).rejects.toThrow('Không đọc được file khóa');
  });
  it('an old photo: there, gone, or Drive away', async () => {
    google(new Response('abc'), new Response('{}', { status: 404 }), new Response('{}', { status: 500 }));
    const drive = new Drive();
    expect([await drive.download('a'), await drive.download('a')]).toEqual([Buffer.from('abc'), null]);
    await expect(drive.download('a')).rejects.toThrow('báo lỗi 500');
  });
  it('refuses an id that could change the address, and a missing key', async () => {
    const urls = google();
    for (const id of ['x/../y', "x' or"]) {
      await expect(new Drive().download(id)).rejects.toThrow('không đúng');
      await expect(new Drive().sheet(id, 1)).rejects.toThrow('không đúng');
    }
    vi.stubEnv('GOOGLE_DRIVE_KEY_FILE', '');
    await expect(new Drive().download('photo')).rejects.toThrow('Chưa nối');
    vi.stubEnv('GOOGLE_DRIVE_KEY_FILE', join(tmp, 'none.json'));
    await expect(new Drive().download('photo')).rejects.toThrow('Không đọc được file khóa');
    expect(urls).toEqual([]);
  });
});
