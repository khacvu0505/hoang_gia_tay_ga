#!/usr/bin/env node
// Tries the real saves of "Chi nhánh, nhân sự" and "Kết nối phần mềm" on the LOCAL demo data and checks each result.
// It changes the demo numbers: run `pnpm demo:reset` afterwards. The user runs it with --save, never Claude.
//
// Usage:  node scripts/try-saves.mjs           (only reads: is the data ready, what would be done)
//         node scripts/try-saves.mjs --save    (does it)
// Needs: the API on http://localhost:3000 and freshly reset demo data.
const API = 'http://localhost:3000'; // local only, on purpose
const SAVE = process.argv.includes('--save');

// The demo owner account made by demo-reset.sh.
const signedIn = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: 'demo1234' }) });
if (!signedIn.ok) {
  console.log('Chưa đăng nhập được bằng admin / demo1234. Chạy `pnpm demo:reset` trước để tạo tài khoản mẫu.');
  process.exit(2);
}
const cookie = signedIn.headers.getSetCookie()[0].split(';')[0];

async function call(method, path, body, headers = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}
async function ok(method, path, body, headers) {
  const r = await call(method, path, body, headers);
  if (r.status >= 300) throw new Error(`${method} ${path} → ${r.status}: ${JSON.stringify(r.data)}`);
  return r.data;
}
const get = (path) => ok('GET', path);

let bad = 0;
function check(what, pass, seen) {
  if (!pass) bad++;
  console.log(`  ${pass ? '✓' : '✗'} ${what}${pass ? '' : `  → thấy: ${JSON.stringify(seen)}`}`);
}
async function part(title, work) {
  console.log(`\n${title}`);
  try {
    await work();
  } catch (e) {
    bad++;
    console.log(`  ✗ ${e.message}`);
  }
}
const statusOn = async (code, date, branchId) =>
  (await get(`/dashboard/people?date=${date}&branchId=${branchId}`)).find((p) => p.code === code)?.status ?? null;

// ---------- is the data ready? ----------
const [staff, branches, unmapped] = await Promise.all([get('/catalog/staff'), get('/catalog/branches'), get('/errors/questions').then((q) => q.codes)]);
const who = (code) => staff.find((s) => s.code === code);
const cn01 = branches.find((b) => b.code === 'CN01');
const cn03 = branches.find((b) => b.code === 'CN03');
const nv900 = unmapped.find((u) => u.code === 'NV900');
const [nv001, nv002, nv003] = ['NV001', 'NV002', 'NV003'].map(who);
const ready = cn01 && cn03 && nv900 && nv001 && nv002 && nv003 && !who('THU-01') && nv002.branch.code === 'CN01' && nv002.moves.length === 0;
if (!ready) {
  console.log('Dữ liệu demo không ở trạng thái ban đầu. Chạy `pnpm demo:reset` trước, rồi chạy lại.');
  process.exit(2);
}
console.log(`Dữ liệu sẵn sàng: ${staff.length} nhân viên, ${branches.length} chi nhánh, ${unmapped.length} mã lạ (NV900: ${nv900.rows} dòng).`);
if (!SAVE) {
  console.log(`Sẽ thử lưu thật:
  1. Mã lạ NV900 là của NV001
  2. NV002 chuyển CN01 → CN03 từ 15/12/2026, rồi chuyển về
  3. Thêm người THU-01, đặt ngày làm cuối, rồi xoá
  4. Tạo khoá, gửi 1 lượt chấm của NV003 ngày 20/12/2026 hai lần, tắt khoá
Chưa ghi gì. Thêm --save để chạy.`);
  process.exit(0);
}

// ---------- the saves ----------
await part('1. Mã chưa nhận ra: NV900 là của NV001', async () => {
  const before = (await get('/errors/counts')).attendance;
  const { retry } = await ok('POST', '/catalog/aliases', { kind: 'staff', code: 'NV900', targetId: nv001.id });
  console.log(`    nhận ${retry.fixed}, trùng ${retry.duplicates}, còn lỗi khác ${retry.stillBad}`);
  check(`đã xét đủ ${nv900.rows} dòng đang chờ`, retry.fixed + retry.duplicates + retry.stillBad === nv900.rows, retry);
  check('có dòng được nhận', retry.fixed > 0, retry);
  check('đã tính lại chấm công', Boolean(retry.summary) && !('error' in retry.summary), retry.summary);
  const after = (await get('/errors/counts')).attendance;
  const left = before - retry.fixed - retry.duplicates; // a punch we already have is set aside by itself
  check(`số lỗi giảm đúng: ${before} → ${left}`, after === left, after);
  check('NV900 không còn trong danh sách mã lạ', !(await get('/errors/questions')).codes.some((u) => u.code === 'NV900'));
  const again = await call('POST', '/catalog/aliases', { kind: 'staff', code: 'NV900', targetId: nv003.id });
  check('không gán được mã đó cho người khác nữa', again.status === 409, again);
});

await part('2. NV002 chuyển CN01 → CN03 từ 15/12/2026', async () => {
  const body = { name: nv002.name, startDate: null, endDate: null, moveDate: '2026-12-15' };
  const { rebuilt } = await ok('PUT', `/catalog/staff/${nv002.id}`, { ...body, branchId: cn03.id });
  check('tính lại từ 15/12', rebuilt?.from === '2026-12-15', rebuilt);
  check('14/12 vẫn ở CN01', (await statusOn('NV002', '2026-12-14', cn01.id)) !== null);
  check('15/12 đã ở CN03', (await statusOn('NV002', '2026-12-15', cn03.id)) !== null);
  check('15/12 không còn ở CN01', (await statusOn('NV002', '2026-12-15', cn01.id)) === null);
  await ok('PUT', `/catalog/staff/${nv002.id}`, { ...body, branchId: cn01.id });
  const now = (await get('/catalog/staff')).find((s) => s.code === 'NV002');
  check('chuyển về: lại ở CN01, không còn lần chuyển nào', now.branch.code === 'CN01' && now.moves.length === 0, now);
  check('15/12 lại ở CN01', (await statusOn('NV002', '2026-12-15', cn01.id)) !== null);
});

await part('3. Thêm người THU-01, vào làm 18/12/2026', async () => {
  const body = { name: 'Người Thử', branchId: cn01.id, startDate: '2026-12-18', endDate: null };
  const { id } = await ok('POST', '/catalog/staff', { ...body, code: 'THU-01' });
  check('17/12 chưa bị tính', (await statusOn('THU-01', '2026-12-17', cn01.id)) === null);
  const first = await statusOn('THU-01', '2026-12-18', cn01.id);
  check('18/12 bị tính vắng (không chấm)', first === 'absent', first);
  await ok('PUT', `/catalog/staff/${id}`, { ...body, endDate: '2026-12-19', moveDate: null });
  check('ngày làm cuối 19/12 vẫn tính', (await statusOn('THU-01', '2026-12-19', cn01.id)) === 'absent');
  check('20/12 thôi tính vắng', (await statusOn('THU-01', '2026-12-20', cn01.id)) === null);
  await ok('DELETE', `/catalog/staff/${id}`);
  check('đã xoá', !(await get('/catalog/staff')).some((s) => s.code === 'THU-01'));
  check('18/12 không còn người này', (await statusOn('THU-01', '2026-12-18', cn01.id)) === null);
  const used = await call('DELETE', `/catalog/staff/${nv001.id}`);
  check('không xoá được người đã có lượt chấm', used.status === 409, used);
});

await part('4. Khoá cho máy chấm công', async () => {
  const made = await ok('POST', '/sources/keys', { name: 'Thử tự động' });
  const rows = [{ staff_code: 'NV003', branch_code: 'CN01', punch_time: '2026-12-20 12:00:00', type: 'in' }];
  const send = (key) => call('POST', '/ingest/attendance', { rows }, { 'x-api-key': key });
  try {
    const one = await send(made.key);
    check('gửi 1 lượt chấm: nhận 1', one.status === 200 && one.data.inserted === 1 && !one.data.repeated, one);
    const two = await send(made.key);
    check('gửi lại y hệt: không tính hai lần', two.status === 200 && two.data.repeated && two.data.inserted === 0, two);
    check('khoá sai bị từ chối', (await send('hg_sai')).status === 401);
    const log = await get('/uploads?kind=attendance');
    check('nhật ký ghi "Máy tự gửi"', log[0]?.method === 'api' && log[0]?.filename === 'Thử tự động', log[0]);
  } finally {
    await ok('DELETE', `/sources/keys/${made.id}`); // never leave a working key behind
  }
  check('tắt khoá rồi thì không gửi được', (await send(made.key)).status === 401);
});

console.log(bad ? `\n✗ ${bad} chỗ chưa đúng.` : '\n✓ Tất cả đều đúng.');
console.log('Số demo đã thay đổi: chạy `pnpm demo:reset` để về như cũ.');
process.exitCode = bad ? 1 : 0;
