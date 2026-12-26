// Finding photos with a fake database and a fake Drive. Nothing leaves this machine.
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { Drive, DriveError, type DriveFile, NotSharedError } from './drive.js';
import { folderKey, parseFolder, PhotosService } from './photos.service.js';
import { PhotosTimer } from './photos.timer.js';
import { awayNow, history, type Problem, type ScanRow } from './scans.js';
import type { ReadingService } from './reading.service.js';

const NOW = new Date('2026-12-23T00:30:00+07:00');
const file = (id: string, o: Partial<DriveFile> = {}): DriveFile => ({ id, name: `${id}.jpg`, mimeType: 'image/jpeg', createdTime: '2026-12-22T11:00:00.000Z', sha256Checksum: `sha-${id}`, ...o });
const dir = (id: string, name: string) => file(id, { name, mimeType: 'application/vnd.google-apps.folder', sha256Checksum: undefined });

type Row = { branchId: number; kind: string | null; driveId: string | null; sha256: string; uploadedAt: Date };
function setup(tree: Record<string, DriveFile[] | DriveError>) {
  const rows: Row[] = [];
  const since: Date[] = [];
  const folders: Record<number, string> = {};
  const scans: (ScanRow & { id: number })[] = [];
  const prisma = {
    photoScan: {
      create: async ({ data }: { data: ScanRow }) => (scans.push({ ...data, readProblem: data.readProblem ?? null, id: scans.length + 1 }), scans.at(-1)!),
      update: async ({ where, data }: { where: { id: number }; data: object }) => Object.assign(scans[where.id - 1], data),
    },
    photoFolder: { findMany: async ({ where }: { where?: { branchId: { in: number[] } } }) => [1, 2].filter((n) => !where || where.branchId.in.includes(n)).map((n) => ({ branchId: n, driveId: `cn${n}`, branch: { code: `CN0${n}` } })),
      upsert: async ({ create: c }: { create: { branchId: number; driveId: string } }) => {
        if (Object.entries(folders).some(([b, d]) => d === c.driveId && Number(b) !== c.branchId)) throw new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' });
        folders[c.branchId] = c.driveId;
      },
      deleteMany: async ({ where }: { where: { branchId: number } }) => delete folders[where.branchId],
    },
    branch: { findUnique: async ({ where }: { where: { id: number } }) => (where.id < 10 ? { id: where.id } : null) },
    photo: {
      findMany: async ({ where }: { where: { OR: [{ driveId: { in: string[] } }, { sha256: { in: string[] } }] } }) =>
        rows.filter((r) => where.OR[0].driveId.in.includes(r.driveId!) || where.OR[1].sha256.in.includes(r.sha256)).map((r) => ({ ...r, branch: { code: `CN0${r.branchId}` } })),
      createMany: async ({ data }: { data: Row[] }) => (rows.push(...data), { count: data.length }),
    },
  };
  const read = async (id: string) => {
    const x = tree[id] ?? [];
    if (x instanceof Error) throw x;
    return [...x];
  };
  const drive = { folders: read, filesSince: (id: string, s: Date) => (since.push(s), read(id.startsWith('cn') ? `${id}_files` : id)) };
  return { service: new PhotosService(prisma as unknown as PrismaService, drive as unknown as Drive), rows, since, folders, scans };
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
    expect(await service.scan(NOW)).toEqual({ folders: 2, added: 4, problems: [] });
    expect(rows.map((r) => [r.branchId, r.kind, r.driveId])).toEqual([[1, 'so_thu', 'a'], [1, 'hoa_don', 'b'], [1, 'hoa_don', 'c'], [2, 'hoa_don', 'd']]);
    expect(since[0].toISOString()).toBe('2026-12-15T17:30:00.000Z');
    expect(await service.scan(NOW)).toEqual({ folders: 2, added: 0, problems: [] });
  });
  it('the same picture twice: the first one sent is kept, the other is reported', async () => {
    const twin = (id: string, h: string) => file(id, { sha256Checksum: 'same', createdTime: `2026-12-22T${h}:00:00.000Z` });
    const { service, rows } = setup({ cn1: both(1), cn2: both(2), h1: [twin('late', '12'), twin('early', '10')], h2: [twin('other', '09')] });
    const r = await service.scan(NOW);
    expect(rows.map((x) => x.driveId)).toEqual(['early']);
    expect(r.problems.map((p) => [p.branch, p.file])).toEqual([['CN01', 'late.jpg'], ['CN02', 'other.jpg']]);
    expect(r.problems.map((p) => p.why)).toEqual(['Trùng với ảnh chi nhánh này đã gửi.', 'Trùng với ảnh đã gửi ở CN01.']);
  });
  it('a picture already uploaded by hand is passed over without a word', async () => {
    const { service, rows } = setup({ cn1: both(1), cn2: both(2), s1: [file('a')] });
    rows.push({ branchId: 1, kind: null, driveId: null, sha256: 'sha-a', uploadedAt: NOW });
    expect(await service.scan(NOW)).toEqual({ folders: 2, added: 0, problems: [] });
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

describe('scan of one branch', () => {
  it('only its folder, and not in the history, or a planned scan of all would seem done', async () => {
    const { service, rows, scans } = setup({ cn1: both(1), cn2: both(2), s1: [file('a')], h2: [file('b')] });
    expect(await service.scanBranch(2)).toEqual({ folders: 1, added: 1, problems: [] });
    expect([rows.map((r) => r.driveId), scans]).toEqual([['b'], []]);
  });
  it('tries once more; without a folder it says so', async () => {
    const { service, since } = setup({ cn1: new DriveError('hỏng'), cn2: both(2) });
    service.retryBranchMs = 0;
    expect((await service.scanBranch(1)).problems).toMatchObject([{ branch: 'CN01', why: 'hỏng' }]);
    expect(since.length).toBeLessThanOrEqual(2);
    await expect(service.scanBranch(99)).rejects.toThrow('chưa có thư mục');
  });
});

describe('a scan with a second try', () => {
  it('only the branch that failed is tried again; what works then is a scan without problems', async () => {
    const tree: Record<string, DriveFile[] | DriveError> = { cn1: new DriveError('mất mạng'), cn2: both(2), h2: [file('b'), file('x', { mimeType: 'application/pdf' })], s1: [file('a')] };
    const { service, scans, since } = setup(tree);
    const waits: number[] = [];
    service.pause = async (ms) => (waits.push(ms), since.splice(0), void (tree.cn1 = both(1)));
    expect(await service.run('00:30')).toMatchObject({ id: 1, folders: 2, added: 2, problems: [{ branch: 'CN02', file: 'x.jpg' }] });
    expect(since).toHaveLength(3); // CN01 and its two folders, not CN02 again
    expect(scans).toMatchObject([{ plan: '00:30', tries: 2, added: 2, folders: 2 }]);
    await service.run();
    expect(scans[1]).toMatchObject({ plan: null, tries: 1, added: 0 });
    expect(waits).toEqual([120_000]);
  });
  it('fails twice: noted with the reason, tried no more; why reading stopped is added to the same line', async () => {
    const { service, scans } = setup({ cn1: new DriveError('hỏng'), cn2: both(2) });
    const pause = vi.fn(async () => {});
    service.pause = pause;
    const { id } = await service.run();
    expect(pause).toHaveBeenCalledExactlyOnceWith(5_000);
    expect(scans[0]).toMatchObject({ tries: 2, problems: [{ branch: 'CN01', file: null, why: 'hỏng', away: 1 }] });
    await service.noteReading(id, null);
    expect(scans[0].readProblem).toBeNull();
    await service.noteReading(id, 'Hết tiền.');
    expect(scans[0].readProblem).toBe('Hết tiền.');
    await expect(service.noteReading(99, 'x')).resolves.toBeUndefined(); // never brings the server down
  });
  it('the button ends the wait of the planned scan, the clock does not', async () => {
    vi.useFakeTimers();
    try {
      const { service, scans } = setup({ cn1: new DriveError('hỏng'), cn2: both(2) });
      const planned = service.run('07:00');
      await vi.advanceTimersByTimeAsync(1000);
      void service.run('07:00');
      await vi.advanceTimersByTimeAsync(1000);
      expect(scans).toHaveLength(0);
      const pressed = service.run();
      await vi.advanceTimersByTimeAsync(0);
      expect((await pressed).id).toBe((await planned).id);
      expect(scans).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the history', () => {
  const on = (at: string) => new Date(`2026-12-${at}:00+07:00`);
  const scan = (at: string, away: number[] = [], o: Partial<ScanRow> = {}): ScanRow => ({ plan: '07:00', startedAt: on(at), tries: 1, folders: 2, added: 0, readProblem: null, problems: away.map((n): Problem => ({ branch: `CN0${n}`, file: null, why: 'hỏng', away: n })), ...o });
  const short = (rows: ScanRow[], first: string, now: string) => history(rows, on(first), on(now).getTime()).map((h) => `${h.at.toISOString().slice(8, 16)}${h.missed ? ' missed' : ''}`);
  it('shows planned scans that never ran, but nothing from before the first one', () => {
    // 22/12 10:00 first ever, by hand; the server was off from then until 23/12 9:12.
    const rows = [scan('23T09:12'), scan('22T10:00', [], { plan: null })];
    expect(short(rows, '22T10:00', '23T12:00')).toEqual(['23T02:12', '22T17:30 missed', '22T03:00']);
    expect(short(rows, '22T10:00', '24T00:35')).toHaveLength(3); // due 5 minutes ago: perhaps still at it
    expect(short(rows, '22T10:00', '24T00:45')[0]).toBe('23T17:30 missed');
    expect(history([], null, Date.now())).toEqual([]);
  });
  it('who is away now, and since when without a break', () => {
    const rows = [scan('24T07:00', [1, 2]), scan('24T00:30', [1]), scan('23T07:00'), scan('23T00:30', [1, 2])];
    expect(awayNow(rows)).toEqual({ since: on('24T00:30'), codes: ['CN01', 'CN02'], all: true, why: 'hỏng' });
    expect(awayNow([scan('24T00:30', [1])])).toMatchObject({ since: on('24T00:30'), all: false });
    expect([awayNow([scan('24T09:00'), ...rows]), awayNow([])]).toEqual([null, null]);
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
  const note = vi.fn(async () => {});
  beforeEach(() => (read.mockClear(), note.mockClear()));
  /** `ran`: what the history says. */
  const clock = (configured: boolean, run: (plan: string) => Promise<unknown>, ran = false) =>
    new PhotosTimer({ run, ranSince: async () => ran, noteReading: note } as unknown as PhotosService, { configured } as Drive, { start: read, state: () => ({ problem: 'hết tiền' }) } as unknown as ReadingService);
  const fine = () => vi.fn(async (_plan: string) => ({ id: 4, added: 0, problems: [] }));
  it('00:30 and 7:00, once each', async () => {
    const run = fine();
    const t = clock(true, run);
    const counts = [];
    for (const now of ['00:29', '00:30', '00:31', '03:00', '07:00', '07:01']) counts.push((await t.tick(at(now)), run.mock.calls.length));
    expect(counts).toEqual([0, 1, 1, 1, 2, 2]);
    expect(run.mock.calls).toEqual([['00:30'], ['07:00']]);
    expect(read).toHaveBeenCalledTimes(2);
    expect(note).toHaveBeenLastCalledWith(4, 'hết tiền');
  });
  it('the server was off at that time: scans when it is back, unless the history says it was done', async () => {
    const run = fine();
    await clock(true, run).tick(at('15:00'));
    expect(run.mock.calls).toEqual([['07:00']]);
    read.mockClear();
    await clock(true, run, true).tick(at('15:00'));
    expect([run.mock.calls.length, read.mock.calls.length]).toEqual([1, 0]);
  });
  it('does not start again while a scan is still running', async () => {
    let end: (r: unknown) => void = () => {};
    const run = vi.fn(() => new Promise((done) => (end = done)));
    const t = clock(true, run);
    const first = t.tick(at('00:30'));
    await t.tick(at('00:31'));
    end({ id: 1, added: 0, problems: [] });
    await first;
    expect(run).toHaveBeenCalledTimes(1);
  });
  it('tries again after a failure; without a Drive key it only reads what was uploaded by hand, within the hour', async () => {
    const run = fine().mockRejectedValueOnce(new Error('db'));
    const t = clock(true, run);
    for (const now of ['00:30', '00:31', '00:32']) await t.tick(at(now));
    expect(run).toHaveBeenCalledTimes(2);
    const off = vi.fn();
    read.mockClear();
    const noDrive = clock(false, off);
    for (const now of ['00:29', '00:30', '00:31']) await noDrive.tick(at(now));
    await clock(false, off).tick(at('15:00'));
    expect(off).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledTimes(1);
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
  it('a hosted server has the text of the key as a setting, no file', async () => {
    vi.stubEnv('GOOGLE_DRIVE_KEY', readFileSync(join(tmp, 'key.json'), 'utf8'));
    vi.stubEnv('GOOGLE_DRIVE_KEY_FILE', '');
    google(Response.json({ id: 'folder' }), Response.json({ files: [] }));
    expect(new Drive().configured).toBe(true);
    expect(await new Drive().account()).toBe('x@example.com');
    await expect(new Drive().folders('folder')).resolves.toEqual([]);
    vi.stubEnv('GOOGLE_DRIVE_KEY', '{"client_email": cut off');
    await expect(new Drive().folders('folder')).rejects.toThrow('Không đọc được file khóa');
  });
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
