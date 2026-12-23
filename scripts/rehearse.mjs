#!/usr/bin/env node
// Rehearses the demo on the LOCAL data: reset → import the 21/12 file → check the numbers of docs/demo-script.md → reset.
// It ends with clean demo data. The user runs it with --run, never Claude.
//
// Usage:  node scripts/rehearse.mjs         (only reads: checks that everything needed is there)
//         node scripts/rehearse.mjs --run   (does it; WIPES the local demo data twice)
// Needs: Docker container hoanggia-db and the API on http://localhost:3100.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const API = 'http://localhost:3100'; // local only, on purpose
const RESET = fileURLToPath(new URL('./demo-reset.sh', import.meta.url));
const FILE = 'attendance_2026-12-21.csv';
const PATH = fileURLToPath(new URL(`../packages/seed/out/${FILE}`, import.meta.url));
const MAPPING = JSON.stringify({ staff_code: 'staff_code', branch_code: 'branch_code', punch_time: 'punch_time', type: 'type' });

let cookie = '';
/** The demo account made by demo-reset.sh. */
async function login(name = 'admin') {
  const res = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: name, password: 'demo1234' }) });
  if (!res.ok) throw new Error(`Chưa đăng nhập được bằng ${name} / demo1234. Chạy \`pnpm demo:reset\` trước để tạo tài khoản mẫu.`);
  cookie = res.headers.getSetCookie()[0].split(';')[0];
}

async function call(path, init = {}) {
  const res = await fetch(API + path, { ...init, headers: { ...init.headers, cookie } });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}
async function get(path) {
  const r = await call(path);
  if (r.status !== 200) throw new Error(`GET ${path} → ${r.status}: ${JSON.stringify(r.data)}`);
  return r.data;
}
function send(path) {
  const form = new FormData();
  form.append('file', new Blob([readFileSync(PATH)]), FILE);
  form.append('mapping', MAPPING);
  return call(path, { method: 'POST', body: form });
}
let bad = 0;
function check(what, seen, want) {
  const pass = JSON.stringify(seen) === JSON.stringify(want);
  if (!pass) bad++;
  console.log(`  ${pass ? '✓' : '✗'} ${what}: ${JSON.stringify(seen)}${pass ? '' : `  (đúng phải là ${JSON.stringify(want)})`}`);
}
function reset() {
  const r = spawnSync(RESET, ['--yes'], { stdio: 'inherit', env: { ...process.env, API_URL: API } });
  if (r.status !== 0) throw new Error('demo-reset.sh không chạy xong.');
}
const waiting = async () => (await get('/errors/counts')).attendance ?? 0;

try {
  if (!process.argv.includes('--run')) await login();
  else {
    console.log('Đưa về dữ liệu demo (cũng tạo lại 2 tài khoản mẫu)');
    reset();
    await login();
  }
  const preview = await send('/uploads/preview'); // saves nothing
  if (preview.status >= 300 || preview.data.total !== 312) throw new Error(`Không đọc được ${FILE}: ${JSON.stringify(preview.data)}`);
  console.log(`API đang chạy, đọc được ${FILE}: ${preview.data.total} dòng.`);
  if (!process.argv.includes('--run')) {
    console.log('Chưa ghi gì. Thêm --run để: đưa về dữ liệu demo → nhập file 21/12 → so số với kịch bản → đưa về dữ liệu demo.');
    process.exit(0);
  }

  console.log('\n1. Dữ liệu demo');
  try {
    check('dòng cần xử lý lúc đầu', await waiting(), 165);

    console.log('\n2. Nhập file 21/12');
    const up = await send('/uploads');
    check('kết quả', { rows: up.data.rows, inserted: up.data.inserted, errors: up.data.errors, duplicates: up.data.duplicates }, { rows: 312, inserted: 297, errors: 12, duplicates: 3 });
    const why = up.data.byReason ?? {};
    check('mỗi loại lỗi 3 dòng', ['missing_field', 'unknown_staff', 'bad_time', 'bad_type'].map((k) => why[k]), [3, 3, 3, 3]);
    check('nhập lại đúng file đó bị từ chối', (await send('/uploads')).status, 409);
    check('dòng cần xử lý', await waiting(), 177);

    console.log('\n3. Bỏ qua 2 dòng như trong kịch bản (NV009 thiếu giờ, NV930)');
    const rows = await get(`/errors?kind=attendance&status=open&fileId=${up.data.fileId}`);
    const picked = [
      rows.find((r) => r.payload.staff_code === 'NV009' && r.reason === 'missing_field'),
      rows.find((r) => r.payload.staff_code === 'NV930'),
    ];
    if (picked.some((r) => !r)) throw new Error('Không thấy dòng NV009 hoặc NV930.');
    for (const r of picked) {
      await call(`/errors/${r.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'ignored' }) });
    }
    check('còn lại', await waiting(), 175);

    console.log('\n4. Trưởng cửa hàng CN01 chỉ thấy cửa hàng mình');
    await login('cn01');
    check('chi nhánh', (await get('/branches')).map((b) => b.code), ['CN01']);
    check('file của công ty', (await get('/uploads')).length, 0);
    check('dòng cần xử lý của công ty', await waiting(), 0);
    check('ngày 21/12 của CN02', (await get('/dashboard/people?date=2026-12-21&branchId=2')).filter((p) => p.branchCode !== 'CN01').length, 0);
    check('trang Người dùng bị chặn', (await call('/users')).status, 403);
    const again = await send('/uploads');
    check('nhập file chung: chỉ lấy dòng của CN01, đã có hết', [again.data.inserted, again.data.otherStore > 250], [0, true]);
    await login();

    console.log('\n5. Chấm công ngày 21/12');
    const [d] = await get('/dashboard/days?from=2026-12-21&to=2026-12-21');
    check('có mặt / trễ / vắng / về sớm / thiếu giờ ra', [d?.present, d?.late, d?.absent, d?.early, d?.missingOut], [147, 20, 5, 5, 1]);
  } finally {
    console.log('\n6. Đưa về dữ liệu demo để sẵn sàng');
    reset();
    await login();
  }
  check('dòng cần xử lý', await waiting(), 165);
  check('số file', (await get('/uploads?kind=attendance')).length, 1);
} catch (e) {
  bad++;
  console.log(`  ✗ ${e.message}`);
}
console.log(bad ? `\n✗ ${bad} chỗ chưa đúng.` : '\n✓ Tất cả đều đúng, dữ liệu demo đã sẵn sàng. Bấm F5 trên trình duyệt.');
process.exitCode = bad ? 1 : 0;
