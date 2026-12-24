#!/usr/bin/env node
// Tries the real saves that nobody had tried yet, on a COPY of the local DB, and prints ĐÚNG / SAI for each step.
// It starts its own API (port 3199) on that copy, without the OpenAI, Google Drive and Zalo keys: nothing is paid for, nothing is sent.
// It works only with branches, people, customers and papers it makes itself. The user runs it with --save, never Claude.
//
// Usage:  node scripts/try-saves-2.mjs           (only looks: is the copy there, what would be done)
//         node scripts/try-saves-2.mjs --save    (does it)
// Needs: the copy "hoanggia_thu" (commands: plans/2026-12-24-correctness-check.md) and a built API (`pnpm --filter api build`).
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import { toXlsx } from '../apps/web/src/sales/xlsx.ts';

const API_DIR = new URL('../apps/api/', import.meta.url);
const pg = createRequire(new URL('package.json', API_DIR))('pg');
const COPY = 'hoanggia_thu';
const PORT = 3199;
const API = `http://localhost:${PORT}`;
const SAVE = process.argv.includes('--save');
const stop = (why) => {
  console.log(why);
  process.exit(2);
};

// ---------- only a copy on this computer ----------
const fromEnv = process.env.DATABASE_URL ?? readFileSync(new URL('.env', API_DIR), 'utf8').match(/^DATABASE_URL="?([^"\n]+)/m)?.[1];
if (!fromEnv) stop('Không thấy DATABASE_URL trong apps/api/.env.');
const mainUrl = new URL(fromEnv);
// ?host= in the address would win over the host name.
if (!['localhost', '127.0.0.1'].includes(mainUrl.hostname) || mainUrl.search.includes('host')) stop(`TỪ CHỐI CHẠY: DB không nằm trên máy này (${mainUrl.hostname}${mainUrl.search}).`);
const copyUrl = new URL(mainUrl);
copyUrl.pathname = `/${COPY}`;
if (mainUrl.pathname === copyUrl.pathname) stop('TỪ CHỐI CHẠY: apps/api/.env đang trỏ vào bản sao, phải trỏ vào DB chính.');

const db = new pg.Client({ connectionString: copyUrl.toString() });
try {
  await db.connect();
} catch (e) {
  stop(`Chưa có bản sao "${COPY}" (${e.message}).\nTạo bản sao theo plans/2026-12-24-correctness-check.md rồi chạy lại.`);
}
const q = async (sql, values) => (await db.query(sql, values)).rows;
const one = async (sql, values) => (await q(sql, values))[0];
if ((await one('SELECT current_database() AS name')).name !== COPY) stop('TỪ CHỐI CHẠY: không phải bản sao.');
if ((await one(`SELECT count(*)::int AS n FROM core.branch WHERE code IN ('THU-A', 'THU-B')`)).n) stop('Bản sao này đã chạy thử rồi. Xoá và tạo lại bản sao, rồi chạy lại.');

const MAIN_JS = new URL('dist/main.js', API_DIR);
const newest = (dir) => Math.max(...readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.endsWith('.spec.ts')).map((f) => statSync(`${f.parentPath}/${f.name}`).mtimeMs));
if (!existsSync(MAIN_JS) || newest(new URL('src/', API_DIR).pathname) > newest(new URL('dist/', API_DIR).pathname)) stop('API chưa build bản mới nhất. Chạy: pnpm --filter api build');
if (await fetch(API).then(() => true, () => false)) stop(`Cổng ${PORT} đang có chương trình khác dùng. Tắt nó rồi chạy lại.`);

console.log(`Bản sao "${COPY}" trên máy này: sẵn sàng.`);
if (!SAVE) {
  console.log(`Sẽ thử lưu thật vào BẢN SAO:
  1. Nhập file .xlsx            5. Khách hàng mới, sửa, thêm xe, xoá
  2. Lịch nghỉ chi nhánh        6. Gõ tay sổ thu, mở lại một dòng
  3. Chuyển người từ ngày mai   7. Trang sổ thu gửi 2 lần, bỏ cả trang
  4. Quy tắc sắp tới, xoá       8. Bỏ và mở lại hóa đơn
                                9. Tài khoản kế toán thật, khoá tài khoản
Chưa ghi gì. Thêm --save để chạy.`);
  await db.end();
  process.exit(0);
}

// ---------- the numbers of the real DB, only read, to show it did not change ----------
async function mainCounts() {
  const url = new URL(mainUrl);
  url.searchParams.set('options', '-c default_transaction_read_only=on');
  const c = new pg.Client({ connectionString: url.toString() });
  await c.connect();
  const { rows } = await c.query(`SELECT (SELECT count(*) FROM core.punch) AS punches, (SELECT count(*) FROM core.staff) AS staff, (SELECT count(*) FROM core.branch) AS branches,
    (SELECT count(*) FROM core.customer) AS customers, (SELECT count(*) FROM core.rule) AS rules, (SELECT count(*) FROM raw.photo) AS photos,
    (SELECT sum(coalesce(cash, 0) + coalesce(transfer, 0)) FROM core.ledger_line WHERE status = 'confirmed') AS money`);
  await c.end();
  return rows[0];
}
const mainBefore = await mainCounts();

// ---------- our own API, on the copy, without keys ----------
const env = { ...process.env, DATABASE_URL: copyUrl.toString(), PORT: String(PORT), SERVE_WEB: '' };
for (const k of ['OPENAI_API_KEY', 'GOOGLE_DRIVE_KEY', 'GOOGLE_DRIVE_KEY_FILE', 'ZALO_BOT_TOKEN', 'ZALO_WEBHOOK_SECRET', 'DEMO_LOGIN']) env[k] = ''; // set and empty: .env does not fill them in
let apiLog = '';
const api = spawn(process.execPath, [MAIN_JS.pathname], { cwd: API_DIR.pathname, env, stdio: ['ignore', 'pipe', 'pipe'] });
for (const s of [api.stdout, api.stderr]) s.on('data', (d) => (apiLog = (apiLog + d).slice(-3000)));
process.on('exit', () => api.kill());
process.on('SIGINT', () => process.exit(130));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; ; i++) {
  if (await fetch(API).then((r) => r.ok, () => false)) break;
  if (api.exitCode !== null || i > 60) stop(`API thử không chạy được:\n${apiLog}`);
  await wait(500);
}

// The owner's login: a session row in the copy only. It opens the door only if our API really works on the copy.
const token = randomBytes(32).toString('base64url');
const owner = await one(`SELECT id FROM core.app_user WHERE role = 'owner' AND locked_at IS NULL ORDER BY id LIMIT 1`);
if (!owner) stop('Bản sao không có tài khoản chủ công ty.');
await q(`INSERT INTO core.session (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')`, [createHash('sha256').update(token).digest('hex'), owner.id]);
const OWNER = `hg_session=${token}`;

async function call(method, path, body, cookie = OWNER) {
  const form = body instanceof FormData;
  const res = await fetch(API + path, { method, headers: { ...(cookie && { cookie }), ...(body !== undefined && !form && { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : form ? body : JSON.stringify(body) });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text.slice(0, 200);
  }
  return { status: res.status, data, cookie: res.headers.getSetCookie()[0]?.split(';')[0] };
}
async function ok(method, path, body) {
  const r = await call(method, path, body);
  if (r.status >= 300) throw new Error(`${method} ${path} → ${r.status}: ${JSON.stringify(r.data)}`);
  return r.data;
}
const get = (path) => ok('GET', path);
if ((await call('GET', '/auth/me')).status !== 200) stop('TỪ CHỐI CHẠY: API thử không đọc bản sao.');

const results = { good: 0, bad: 0 };
function check(what, seen, want) {
  const pass = JSON.stringify(seen) === JSON.stringify(want);
  results[pass ? 'good' : 'bad']++;
  console.log(`  ${pass ? 'ĐÚNG' : 'SAI '}  ${what}${pass ? '' : `\n          thấy ${JSON.stringify(seen)}\n          cần  ${JSON.stringify(want)}`}`);
}
async function part(title, work) {
  console.log(`\n${title}`);
  try {
    await work();
  } catch (e) {
    results.bad++;
    console.log(`  SAI   dừng giữa chừng: ${e.message}`);
  }
}

// ---------- test data ----------
const DAY = 86_400_000;
const vnDay = (add = 0) => new Date(Date.now() + 7 * 3_600_000 + add * DAY).toISOString().slice(0, 10);
const [today, tomorrow] = [vnDay(), vnDay(1)];
const vn = (d) => d.split('-').reverse().join('/');
// A day of the sample data where everyone else has punches.
const { d: DATA } = await one(`SELECT to_char(max(date), 'YYYY-MM-DD') AS d FROM mart.daily_branch WHERE source_status = 'received'`);
const before = (day, n) => new Date(Date.parse(day) - n * DAY).toISOString().slice(0, 10);
const A = await ok('POST', '/catalog/branches', { code: 'THU-A', name: 'Thử · Chi nhánh A' });
const B = await ok('POST', '/catalog/branches', { code: 'THU-B', name: 'Thử · Chi nhánh B' });
const idOf = async (code) => (await get('/catalog/branches')).find((b) => b.code === code).id;
const [a, b] = [A.id ?? (await idOf('THU-A')), B.id ?? (await idOf('THU-B'))];
const person = (code) => ({ code, name: `Người Thử ${code}`, branchId: a, startDate: before(DATA, 2), endDate: null });
const { id: p1 } = await ok('POST', '/catalog/staff', person('THU-01'));
await ok('POST', '/catalog/staff', person('THU-02'));

const shop = async (day, code = 'THU-A') => {
  const s = (await get(`/dashboard/branches?date=${day}`)).find((x) => x.code === code);
  return s ? { state: s.sourceStatus, total: s.staffTotal, present: s.present, late: s.late, absent: s.absent, early: s.early } : null;
};
const total = async (day) => {
  const d = (await get(`/dashboard/days?from=${day}&to=${day}`)).find((x) => x.date === day);
  return d ? [d.staffTotal, d.present, d.late, d.absent] : [0, 0, 0, 0];
};
const plus = (x, y) => x.map((v, i) => v + y[i]);
/** Everything the pages show for the days up to DATA, in one text. */
const picture = async () => {
  const from = before(DATA, 13);
  const days = Array.from({ length: 14 }, (_, i) => before(DATA, i));
  return JSON.stringify([await get(`/dashboard/days?from=${from}&to=${DATA}`), ...(await Promise.all(days.flatMap((d) => [get(`/dashboard/branches?date=${d}`), get(`/dashboard/people?date=${d}`)])))]);
};
const xlsx = (rows) => new Blob([toXlsx([{ name: 'Chấm công', widths: [12, 12, 22, 10], rows }])]);
const upload = (name, blob, mapping) => {
  const f = new FormData();
  f.append('file', blob, name);
  f.append('mapping', JSON.stringify(mapping));
  return call('POST', '/uploads', f);
};
/** What the pages say, and the same sums made here from the rows. */
const money = async (day, code = 'THU-A') => {
  const r = (await get('/sales/days')).days.find((x) => x.date === day && x.code === code);
  return r ? { revenue: r.revenue, visits: r.visits, waiting: r.waiting } : null;
};
const allMoney = async () => Number((await one(`SELECT coalesce(sum(coalesce(cash, 0) + coalesce(transfer, 0)), 0)::text AS n FROM core.ledger_line WHERE status = 'confirmed'`)).n);
const appMoney = async () => (await get('/sales/days')).days.reduce((t, d) => t + d.revenue, 0);
/** A small real PNG, another one each time. */
let shade = 0;
function png() {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [len, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    len.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(1, 0);
  head.writeUInt32BE(1, 4);
  head.set([8, 2], 8);
  return new Blob([Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from([0, 200, 100, ++shade]))), chunk('IEND', Buffer.alloc(0))])]);
}
async function photo(name) {
  const f = new FormData();
  f.append('branchId', String(a));
  f.append('file', png(), name);
  return ok('POST', '/ledger/uploads', f);
}
// Phones and plates nobody has.
const phones = (await q(`SELECT p FROM (SELECT '09000' || lpad(n::text, 5, '0') AS p FROM generate_series(1, 500) n) x WHERE NOT EXISTS (SELECT 1 FROM core.customer c WHERE c.phone = x.p) ORDER BY p LIMIT 4`)).map((r) => r.p);

try {
  await part('1. Nhập file .xlsx', async () => {
    const all = await total(DATA);
    const heads = ['Mã NV', 'Chi nhánh', 'Giờ', 'Vào/Ra'];
    const map = { staff_code: 'Mã NV', branch_code: 'Chi nhánh', punch_time: 'Giờ', type: 'Vào/Ra' };
    const file = xlsx([heads, ['THU-01', 'THU-A', `${vn(DATA)} 07:45`, 'Vào'], ['THU-01', 'THU-A', `${vn(DATA)} 17:00`, 'Ra'], ['THU-KHONG-CO', 'THU-A', `${vn(DATA)} 07:00`, 'Vào']]);
    const rowsBefore = (await get('/errors/counts')).rows;
    const r = await upload('thu.xlsx', file, map);
    check('lưu được: 3 dòng, 2 lượt chấm, 1 dòng lạ', [r.status, r.data.rows, r.data.inserted, r.data.errors], [201, 3, 2, 1]);
    check('chi nhánh thử: 1 người đi trễ và về sớm, 1 người vắng', await shop(DATA), { state: 'received', total: 2, present: 1, late: 1, absent: 1, early: 1 });
    check('toàn công ty tăng đúng 2 người, 1 có mặt, 1 trễ, 1 vắng', await total(DATA), plus(all, [2, 1, 1, 1]));
    check('dòng chờ trả lời tăng 1', (await get('/errors/counts')).rows, rowsBefore + 1);
    check('gửi lại đúng file đó: bị từ chối', (await upload('thu-2.xlsx', file, map)).status, 409);
    check('gửi lại không làm đổi số', await total(DATA), plus(all, [2, 1, 1, 1]));
  });

  await part('2. Lịch nghỉ chi nhánh', async () => {
    const start = await picture();
    const { ids } = await ok('POST', '/closures', { branchIds: [a], dateFrom: DATA, dateTo: DATA, reason: 'Thử nghỉ' });
    check('ngày nghỉ: không ai bị tính vắng', await shop(DATA), { state: 'closed', total: 0, present: 0, late: 0, absent: 0, early: 0 });
    await ok('PUT', `/closures/${ids[0]}`, { branchId: a, dateFrom: before(DATA, 1), dateTo: before(DATA, 1), reason: 'Thử nghỉ' });
    check('dời ngày nghỉ sang hôm trước: ngày cũ tính lại như thường', (await shop(DATA)).state, 'received');
    check('hôm trước thành ngày nghỉ', (await shop(before(DATA, 1))).state, 'closed');
    await ok('DELETE', `/closures/${ids[0]}`);
    check('xoá lịch nghỉ: mọi số về như cũ', (await picture()) === start, true);
  });

  await part(`3. Chuyển THU-01 từ THU-A sang THU-B từ ngày mai (${vn(tomorrow)}), rồi huỷ`, async () => {
    const start = await picture();
    const body = { name: 'Người Thử THU-01', startDate: before(DATA, 2), endDate: null, moveDate: tomorrow };
    const me = async () => {
      const s = (await get('/catalog/staff')).find((x) => x.code === 'THU-01');
      return [s.branch.code, s.next?.branch.code ?? null, s.next?.date ?? null];
    };
    const heads = async () => (await get('/catalog/branches')).filter((x) => x.code.startsWith('THU-')).map((x) => x.staffCount);
    const headsBefore = await heads();
    await ok('PUT', `/catalog/staff/${p1}`, { ...body, branchId: b });
    check('hôm nay vẫn ở THU-A, có báo lịch chuyển', await me(), ['THU-A', 'THU-B', tomorrow]);
    check('số người mỗi chi nhánh hôm nay không đổi', await heads(), headsBefore);
    check('Tìm kiếm vẫn ghi THU-A', (await get('/search?q=THU-01')).staff[0]?.branchCode, 'THU-A');
    check('số các ngày đã qua không đổi', (await picture()) === start, true);
    const r = await upload('thu-chuyen.xlsx', xlsx([['Mã NV', 'Giờ', 'Vào/Ra'], ['THU-01', `${vn(today)} 07:00`, 'Vào'], ['THU-01', `${vn(tomorrow)} 07:00`, 'Vào']]), { staff_code: 'Mã NV', punch_time: 'Giờ', type: 'Vào/Ra' });
    check('nhập lượt chấm hôm nay và ngày mai, không ghi chi nhánh', [r.status, r.data.inserted], [201, 2]);
    const where = async (d) => (await get(`/dashboard/people?date=${d}`)).find((x) => x.code === 'THU-01')?.branchCode ?? null;
    check('hôm nay tính ở THU-A, ngày mai tính ở THU-B', [await where(today), await where(tomorrow)], ['THU-A', 'THU-B']);
    const second = await call('PUT', `/catalog/staff/${p1}`, { ...body, branchId: (await get('/catalog/branches')).find((x) => !x.code.startsWith('THU-')).id });
    check('đang có lịch chuyển thì không đặt thêm lịch khác', second.status, 409);
    await ok('DELETE', `/catalog/staff/${p1}/move`);
    check('huỷ: ở THU-A, không còn lịch', await me(), ['THU-A', null, null]);
    check('huỷ: ngày mai lại tính ở THU-A', (await q(`SELECT b.code FROM mart.daily_attendance d JOIN core.branch b ON b.id = d.branch_id WHERE d.staff_id = $1 AND d.date = $2`, [p1, tomorrow]))[0]?.code, 'THU-A');
    check('huỷ: số các ngày đã qua vẫn như cũ', (await picture()) === start, true);
    check('huỷ lần nữa: báo không còn lịch', (await call('DELETE', `/catalog/staff/${p1}/move`)).status, 409);
  });

  await part('4. Quy tắc sắp tới, rồi xoá', async () => {
    const rule = (validFrom, lateAfter) => ({ branchId: a, lateAfter, graceMin: 0, earlyBefore: '16:00', validFrom });
    const { ruleId: first } = await ok('POST', '/rules', rule(DATA, '08:00'));
    check('quy tắc riêng của THU-A từ ngày đó: 07:45 hết trễ, 17:00 hết về sớm', await shop(DATA), { state: 'received', total: 2, present: 1, late: 0, absent: 1, early: 0 });
    const start = await picture();
    const until = async () => (await get('/rules')).find((x) => x.id === first).validTo;
    const { ruleId: next } = await ok('POST', '/rules', rule(tomorrow, '06:00'));
    check('có quy tắc từ ngày mai: quy tắc trước dừng hết hôm nay', await until(), today);
    check('số các ngày đã qua không đổi', (await picture()) === start, true);
    await ok('DELETE', `/rules/${next}`);
    check('xoá: quy tắc trước lại áp dụng tiếp, không có ngày kết thúc', await until(), null);
    check('xoá: số các ngày đã qua không đổi', (await picture()) === start, true);
    check('quy tắc đã bắt đầu thì không xoá được', (await call('DELETE', `/rules/${first}`)).status, 409);
  });

  await part('5. Khách hàng', async () => {
    const count = async () => (await get('/customers?page=1')).total;
    const n = await count();
    const made = await ok('POST', '/customers', { phone: phones[0], name: 'Khách Thử', plate: '99901', bike: 'Xe Thử' });
    check('thêm khách mới', [made.existed, await count()], [false, n + 1]);
    const again = await ok('POST', '/customers', { phone: phones[0], name: 'Tên Khác' });
    check('thêm lại số đó: mở khách cũ, không tạo thêm', [again.id === made.id, again.existed, await count()], [true, true, n + 1]);
    await ok('PUT', `/customers/${made.id}`, { name: 'Khách Thử 2' });
    await ok('POST', `/customers/${made.id}/bikes`, { plate: '99902', bike: 'Xe Hai' });
    const c = await get(`/customers/${made.id}`);
    check('đổi tên, thêm xe thứ hai', [c.name, c.vehicles.map((v) => v.plate)], ['Khách Thử 2', ['99901', '99902']]);
    check('thêm trùng biển số: bị từ chối', (await call('POST', `/customers/${made.id}/bikes`, { plate: '99902' })).status, 409);
    check('tìm theo số điện thoại ra đúng khách', (await get(`/customers?q=${phones[0]}`)).customers.map((x) => x.id), [made.id]);
    await ok('DELETE', `/customers/${made.id}`);
    check('xoá: không còn, tổng về như cũ', [(await call('GET', `/customers/${made.id}`)).status, await count()], [404, n]);
  });

  // Papers go on the newest day of the sổ thu, so that they are in the month the pages show.
  const { lastDate: BOOK } = await get('/sales/days');
  let typed = 0;
  const line = (i, cash, transfer) => ({ plate: `9990${i}`, phone: phones[i], bike: 'Xe Thử', work: 'Việc thử', cash, transfer, billId: null });
  await part('6. Gõ tay sổ thu', async () => {
    const [app0, own0] = [await appMoney(), await allMoney()];
    const { id: photoId } = await photo('thu-so-1.png');
    check('ảnh tải lên đang chờ, không bị đọc (không tốn tiền)', [(await get('/ledger/uploads')).photos.find((x) => x.id === photoId)?.state, (await one('SELECT count(*)::int AS n FROM raw.photo_read WHERE photo_id = $1', [photoId])).n], ['waiting', 0]);
    typed = (await ok('POST', `/ledger/photos/${photoId}/type`)).id;
    const add = (rowNo, l) => call('POST', `/ledger/pages/${typed}/lines`, { rowNo, ...l });
    check('chưa chọn ngày thì chưa gõ được', (await add(1, line(1, 100_000, null))).status, 409);
    check('không nhận ngày mai', (await call('PUT', `/ledger/pages/${typed}/date`, { date: tomorrow })).status, 400);
    await ok('PUT', `/ledger/pages/${typed}/date`, { date: BOOK });
    check('gõ 3 dòng', [(await add(1, line(1, 100_000, null))).status, (await add(2, line(2, null, 200_000))).status, (await add(3, line(3, 250_000, 50_000))).status], [200, 200, 200]);
    check('bấm lưu 2 lần cùng một dòng: chỉ tính một', (await add(3, line(3, 250_000, 50_000))).status, 409);
    check('doanh thu chi nhánh thử: 600.000 đ, 3 lượt', await money(BOOK), { revenue: 600_000, visits: 3, waiting: 0 });
    check('toàn công ty tăng đúng 600.000 đ (số của app, và cộng thẳng từ DB)', [(await appMoney()) - app0, (await allMoney()) - own0], [600_000, 600_000]);
    check('trang chi nhánh ra cùng số', (await get('/sales/branch/THU-A')).days.filter((d) => d.date === BOOK).map((d) => [d.revenue, d.visits]), [[600_000, 3]]);
    const l3 = (await get(`/ledger/pages/${typed}`)).lines.find((l) => l.rowNo === 3);
    await ok('POST', `/ledger/lines/${l3.id}/reopen`);
    check('mở lại 1 dòng: 300.000 đ ra khỏi doanh thu, thành chờ duyệt', await money(BOOK), { revenue: 300_000, visits: 2, waiting: 300_000 });
    await ok('POST', `/ledger/lines/${l3.id}/confirm`, line(3, 250_000, 50_000));
    check('duyệt lại: đủ 600.000 đ', await money(BOOK), { revenue: 600_000, visits: 3, waiting: 0 });
  });

  /** A page as the AI would have read it, put straight into the copy: reading for real costs money. */
  async function readPage(day, rows, reasons) {
    const { id: photoId } = await photo('thu-so.png');
    const { id } = await one('INSERT INTO core.ledger_page (branch_id, photo_id, date) VALUES ($1, $2, $3) RETURNING id', [a, photoId, day]);
    for (const [i, r] of rows.entries()) await q(`INSERT INTO core.ledger_line (page_id, row_no, plate, phone, bike, work, is_bill, cash, transfer, status, reasons) VALUES ($1, $2, $3, $4, $5, $6, false, $7, $8, 'draft', $9)`, [id, i + 1, r.plate, r.phone, r.bike, r.work, r.cash, r.transfer, reasons]);
    return id;
  }
  await part('7. Trang sổ thu gửi 2 lần, bỏ cả trang', async () => {
    const own0 = await allMoney();
    const twice = await readPage(BOOK, [line(1, 100_000, null), line(2, null, 200_000), line(3, 250_000, 50_000)], ['already']);
    const page = await get(`/ledger/pages/${twice}`);
    check('trang gửi lần 2 chỉ đúng về trang gửi trước', page.sentBefore?.id ?? null, typed);
    check('chưa duyệt: không cộng vào doanh thu', [await money(BOOK), await allMoney()], [{ revenue: 600_000, visits: 3, waiting: 600_000 }, own0]);
    await ok('POST', '/ledger/lines/remove', { ids: page.lines.map((l) => l.id) });
    check('bỏ cả trang trùng: doanh thu vẫn 600.000 đ, hết chờ', [await money(BOOK), await allMoney()], [{ revenue: 600_000, visits: 3, waiting: 0 }, own0]);
    const other = before(BOOK, 1);
    const wrong = await readPage(other, [line(1, 100_000, null)], ['page_date']);
    await ok('POST', '/ledger/lines/remove', { ids: (await get(`/ledger/pages/${wrong}`)).lines.map((l) => l.id) });
    check('ngày chỉ có 1 trang và đã bỏ hết: phải là "chưa có sổ thu", không phải 0 đ', await money(other), null);
  });

  await part('8. Bỏ và mở lại hóa đơn', async () => {
    const { id: photoId } = await photo('thu-hoa-don.png');
    const { id: bill } = await one(`INSERT INTO core.repair_bill (branch_id, photo_id, serial, date, plate, written_total, status, reasons) VALUES ($1, $2, 'THU-1', $3, '99901', 900000, 'draft', '{not_in_ledger}') RETURNING id`, [a, photoId, BOOK]);
    await q(`INSERT INTO core.repair_bill_item (bill_id, no, work, amount) VALUES ($1, 1, 'Món thử', 900000)`, [bill]);
    const [own0, app0, todo] = [await allMoney(), await appMoney(), (await get('/ledger/count')).todo];
    const state = () => one('SELECT status::text AS status, line_id AS line FROM core.repair_bill WHERE id = $1', [bill]);
    await ok('POST', `/ledger/bills/${bill}/remove`);
    check('bỏ: hết chờ, nằm trong danh sách đã bỏ', [await state(), (await get('/ledger/count')).todo, (await get('/ledger/pages')).removedBills.some((x) => x.id === bill)], [{ status: 'removed', line: null }, todo - 1, true]);
    await ok('POST', `/ledger/bills/${bill}/reopen`);
    check('mở lại: chờ, chưa gắn dòng nào', [await state(), (await get('/ledger/count')).todo], [{ status: 'draft', line: null }, todo]);
    check('doanh thu không đổi', [await allMoney(), await appMoney()], [own0, app0]);
    check('mở lại lần nữa: bị từ chối', (await call('POST', `/ledger/bills/${bill}/reopen`)).status, 409);
  });

  await part('9. Tài khoản kế toán thật', async () => {
    const made = await ok('POST', '/users', { login: 'thu-ke-toan', name: 'Kế toán Thử', role: 'accountant' });
    const password = made.password ?? Object.values(made).find((v) => typeof v === 'string' && v.length >= 8 && v !== 'thu-ke-toan');
    check('sai mật khẩu: không vào được', (await call('POST', '/auth/login', { login: 'thu-ke-toan', password: 'sai-mat-khau' }, null)).status, 401);
    const { status, cookie } = await call('POST', '/auth/login', { login: 'thu-ke-toan', password }, null);
    check('đúng mật khẩu: vào được', [status < 300, Boolean(cookie)], [true, true]);
    const as = async (path) => (await call('GET', path, undefined, cookie)).status;
    check('xem được doanh thu, sổ thu; bị chặn ở quy tắc, người dùng, Trợ lý AI', [await as('/sales/days'), await as('/ledger/pages'), await as('/rules'), await as('/users'), await as('/assistant')], [200, 200, 403, 403, 403]);
    check('không đăng nhập: bị chặn; không có cửa dùng thử', [(await call('GET', '/sales/days', undefined, null)).status, (await call('POST', '/auth/demo', undefined, null)).status], [401, 404]);
    await ok('POST', `/users/${(await get('/users')).find((u) => u.login === 'thu-ke-toan').id}/lock`, { locked: true });
    check('khoá tài khoản: đang mở cũng bị đẩy ra ngay', await as('/sales/days'), 401);
  });
} finally {
  api.kill();
  await db.end();
}
console.log('\nDB chính (chỉ đọc)');
check('không có gì thay đổi', await mainCounts(), mainBefore);
console.log(`\n${results.good} ĐÚNG, ${results.bad} SAI. Dán toàn bộ kết quả này cho Claude.`);
process.exit(results.bad ? 1 : 0);
