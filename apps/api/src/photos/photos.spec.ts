// Finding photos with a fake database and a fake Drive. Nothing leaves this machine.
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { Drive, DriveError, type DriveFile } from './drive.js';
import { folderKey, parseFolder, PhotosService } from './photos.service.js';
import { PhotosTimer } from './photos.timer.js';
import type { ReadingService } from './reading.service.js';

const NOW = new Date('2026-12-23T00:30:00+07:00');
const file = (id: string, o: Partial<DriveFile> = {}): DriveFile => ({ id, name: `${id}.jpg`, mimeType: 'image/jpeg', createdTime: '2026-12-22T11:00:00.000Z', sha256Checksum: `sha-${id}`, ...o });
const dir = (id: string, name: string) => file(id, { name, mimeType: 'application/vnd.google-apps.folder', sha256Checksum: undefined });

type Row = { branchId: number; kind: string | null; driveId: string; sha256: string; uploadedAt: Date };
function setup(tree: Record<string, DriveFile[] | DriveError>) {
  const rows: Row[] = [];
  const since: Date[] = [];
  const folders: Record<number, string> = {};
  const prisma = {
    photoFolder: { findMany: async () => [1, 2].map((n) => ({ branchId: n, driveId: `cn${n}`, branch: { code: `CN0${n}` } })),
      upsert: async ({ create: c }: { create: { branchId: number; driveId: string } }) => {
        if (Object.entries(folders).some(([b, d]) => d === c.driveId && Number(b) !== c.branchId)) throw new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' });
        folders[c.branchId] = c.driveId;
      },
      deleteMany: async ({ where }: { where: { branchId: number } }) => delete folders[where.branchId],
    },
    branch: { findUnique: async ({ where }: { where: { id: number } }) => (where.id < 10 ? { id: where.id } : null) },
    photo: {
      findMany: async ({ where }: { where: { OR: [{ driveId: { in: string[] } }, { sha256: { in: string[] } }] } }) =>
        rows.filter((r) => where.OR[0].driveId.in.includes(r.driveId) || where.OR[1].sha256.in.includes(r.sha256)),
      createMany: async ({ data }: { data: Row[] }) => (rows.push(...data), { count: data.length }),
    },
  };
  const read = async (id: string) => {
    const x = tree[id] ?? [];
    if (x instanceof Error) throw x;
    return [...x];
  };
  const drive = { folders: read, filesSince: (id: string, s: Date) => (since.push(s), read(id.startsWith('cn') ? `${id}_files` : id)) };
  return { service: new PhotosService(prisma as unknown as PrismaService, drive as unknown as Drive), rows, since, folders };
}
const both = (n: number) => [dir(`s${n}`, 'Sổ thu'), dir(`h${n}`, 'Hóa đơn')];

describe('folder names', () => {
  it('any usual way of typing them', () => {
    expect(['Sổ thu', 'so_thu', 'SỔ THU', 'Sổ thu'.normalize('NFD')].map(folderKey)).toEqual(Array(4).fill('sothu'));
    expect(['Hóa đơn', 'Hoá Đơn', 'hoa_don'].map(folderKey)).toEqual(Array(3).fill('hoadon'));
  });
});

describe('scan', () => {
  it('notes new photos under the right branch and kind, once', async () => {
    const { service, rows, since } = setup({ cn1: both(1), cn2: both(2), s1: [file('a')], h1: [file('b'), file('c')], h2: [file('d')] });
    expect(await service.scan(NOW)).toEqual({ added: 4, problems: [] });
    expect(rows.map((r) => [r.branchId, r.kind, r.driveId])).toEqual([[1, 'so_thu', 'a'], [1, 'hoa_don', 'b'], [1, 'hoa_don', 'c'], [2, 'hoa_don', 'd']]);
    expect(since[0].toISOString()).toBe('2026-12-15T17:30:00.000Z');
    expect(await service.scan(NOW)).toEqual({ added: 0, problems: [] });
  });
  it('the same picture twice: the first one sent is kept, the other is reported', async () => {
    const twin = (id: string, h: string) => file(id, { sha256Checksum: 'same', createdTime: `2026-12-22T${h}:00:00.000Z` });
    const { service, rows } = setup({ cn1: both(1), cn2: both(2), h1: [twin('late', '12'), twin('early', '10')], h2: [twin('other', '09')] });
    const r = await service.scan(NOW);
    expect(rows.map((x) => x.driveId)).toEqual(['early']);
    expect(r.problems.map((p) => [p.branch, p.file])).toEqual([['CN01', 'late.jpg'], ['CN02', 'other.jpg']]);
  });
  it('a file that is not a picture is reported, not saved', async () => {
    const { service, rows } = setup({ cn1: both(1), cn2: both(2), s1: [file('x', { mimeType: 'application/pdf' })] });
    expect((await service.scan(NOW)).problems).toEqual([{ branch: 'CN01', file: 'x.jpg', why: 'Không phải ảnh.' }]);
    expect(rows).toEqual([]);
  });
  it('one branch with a problem does not stop the next', async () => {
    const { service, rows } = setup({ cn1: new DriveError('hỏng'), cn2: [dir('s2', 'Sổ thu')], s2: [file('a')] });
    const r = await service.scan(NOW);
    expect(r.problems.map((p) => p.why)).toEqual(['hỏng']);
    expect(rows.map((x) => x.driveId)).toEqual(['a']);
  });
  it('photos lying together are noted without a kind; another folder inside is reported, not read', async () => {
    const { service, rows } = setup({ cn1: [dir('old', 'anh cu'), dir('h1', 'hoa_don')], cn1_files: [file('a'), file('b')], h1: [file('c')], old: [file('x')] });
    const r = await service.scan(NOW);
    expect(rows.map((x) => [x.driveId, x.kind])).toEqual([['a', null], ['b', null], ['c', 'hoa_don']]);
    expect(r.problems.map((p) => p.why)).toEqual(['Ảnh trong thư mục "anh cu" không được đọc. Hãy để ảnh ngay trong thư mục chi nhánh.']);
  });
});

describe('choosing a folder', () => {
  const ID = '1AP-CHIpmFuF2nRjbWPF_5Xj2V4Xl-xhK';
  it('a link in its usual forms, or the id', () => {
    for (const link of [`https://drive.google.com/drive/folders/${ID}`, `https://drive.google.com/drive/u/0/folders/${ID}?usp=sharing`, ` ${ID} `]) expect(parseFolder({ link })).toBe(ID);
    expect(parseFolder({ link: null })).toBeNull();
    for (const link of ['', 'abc', undefined, 5, `https://evil.example/folders/${ID}`, `https://drive.google.com/file/d/${ID}/view`]) expect(() => parseFolder({ link })).toThrow('không phải link');
  });
  it('is checked on Drive first, one branch per folder', async () => {
    const { service, folders } = setup({ good: both(1), empty: [], tooHigh: [dir('x', 'CN1')], gone: new DriveError('chưa chia sẻ') });
    await expect(service.setFolder(1, 'gone')).rejects.toThrow('chưa chia sẻ');
    await expect(service.setFolder(1, 'empty')).resolves.toEqual({ branchId: 1 });
    await expect(service.setFolder(1, 'tooHigh')).rejects.toThrow('còn thư mục "CN1"');
    await expect(service.setFolder(99, 'good')).rejects.toThrow('Không tìm thấy');
    await service.setFolder(1, 'good');
    await expect(service.setFolder(2, 'good')).rejects.toThrow('chi nhánh khác');
    expect(folders).toEqual({ 1: 'good' });
    await service.setFolder(1, null);
    expect(folders).toEqual({});
  });
});

describe('the clock', () => {
  const at = (s: string) => Date.parse(`2026-12-22T${s}:00+07:00`);
  const read = vi.fn(async () => {});
  beforeEach(() => read.mockClear());
  const clock = (configured: boolean, run: () => Promise<unknown>) => new PhotosTimer({ run } as unknown as PhotosService, { configured } as Drive, { start: read } as unknown as ReadingService);
  it('00:30 and 7:00, once each', async () => {
    const run = vi.fn(async () => ({ added: 0, problems: [] }));
    const t = clock(true, run);
    const counts = [];
    for (const now of ['00:29', '00:30', '00:31', '03:00', '07:00', '07:01']) counts.push((await t.tick(at(now)), run.mock.calls.length));
    expect(counts).toEqual([0, 1, 1, 1, 2, 2]);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it('tries again after a failure, and does nothing without a key', async () => {
    const run = vi.fn(async () => ({ added: 0, problems: [] })).mockRejectedValueOnce(new Error('db'));
    const t = clock(true, run);
    for (const now of ['00:30', '00:31', '00:32']) await t.tick(at(now));
    expect(run).toHaveBeenCalledTimes(2);
    const off = vi.fn();
    await clock(false, off).tick(at('00:30'));
    expect(off).not.toHaveBeenCalled();
  });
  it('the button and the clock together make one run', async () => {
    const { service, rows } = setup({ cn1: both(1), cn2: both(2), s1: [file('a', { createdTime: new Date().toISOString() })] });
    const [a, b] = await Promise.all([service.run(), service.run()]);
    expect([a === b, a.added, rows.length]).toEqual([true, 1, 1]);
  });
});

describe('Drive', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'drive-'));
  beforeAll(() => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    writeFileSync(join(tmp, 'key.json'), JSON.stringify({ client_email: 'x@example.com', private_key: privateKey }));
  });
  beforeEach(() => vi.stubEnv('GOOGLE_DRIVE_KEY_FILE', join(tmp, 'key.json')));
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

  it('follows every page and logs in once', async () => {
    const urls = google(Response.json({ files: [file('a')], nextPageToken: 'p2' }), Response.json({ files: [file('b')] }));
    expect((await new Drive().filesSince('folder', NOW)).map((f) => f.id)).toEqual(['a', 'b']);
    expect(urls[1]).toContain('pageToken=p2');
  });
  it('says so when the folder is not shared', async () => {
    // Google lists a folder that is not shared as empty; only asking for the folder itself gives a 404.
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('/token') ? Response.json({ access_token: 't', expires_in: 3600 }) : url.includes('/files/folder?') ? new Response('{}', { status: 404 }) : Response.json({ files: [] }),
    );
    await expect(new Drive().folders('folder')).rejects.toThrow('Link chưa được chia sẻ');
  });
  it('a shared folder without folders inside is fine', async () => {
    google(Response.json({ id: 'folder' }), Response.json({ files: [] }));
    await expect(new Drive().folders('folder')).resolves.toEqual([]);
  });
  it('refuses an id that could change the query, and a missing key', async () => {
    const urls = google();
    await expect(new Drive().folders("x' or name contains '")).rejects.toThrow('không đúng');
    vi.stubEnv('GOOGLE_DRIVE_KEY_FILE', '');
    await expect(new Drive().folders('folder')).rejects.toThrow('Chưa nối');
    vi.stubEnv('GOOGLE_DRIVE_KEY_FILE', join(tmp, 'none.json'));
    await expect(new Drive().folders('folder')).rejects.toThrow('Không đọc được file khóa');
    expect(urls).toEqual([]);
  });
});
