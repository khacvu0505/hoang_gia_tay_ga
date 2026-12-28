// One plain sentence for every request that changes something. A test fails when a new route has none.
import { branchOn } from '../catalog/branch-on.js';
import { templateOf } from '../messages/templates.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { localDate } from '../summary/summary.service.js';

/** The values worth comparing, with the words the pages use. Only what is named here is ever kept. */
export type Row = Record<string, string | null>;
export type Change = { what: string; from: string | null; to: string | null };
/** `about` is looked up before the request runs: a deleted thing still has its name in the log. */
type Ctx = { id: number; p: Record<string, string>; body: Record<string, unknown>; result: Record<string, unknown>; row: Row | null; about: string | null };
type Look<T> = (db: PrismaService, c: Pick<Ctx, 'id' | 'p' | 'body'>) => Promise<T | null>;
export type Action = { say: string | ((c: Ctx) => string); row?: Look<Row>; about?: Look<string> };

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10).split('-').reverse().join('/') : null);
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 80) : '');
/** "2026-12-24" as people write it. */
const vn = (v: unknown) => str(v).split('-').reverse().join('/');
const count = (v: unknown) => (Array.isArray(v) ? v.length : 1);
const shop = async (db: PrismaService, id: unknown) => (typeof id === 'number' && id > 0 ? ((await db.branch.findUnique({ where: { id }, select: { code: true } }))?.code ?? null) : null);

const staff: Look<Row> = async (db, { id }) => {
  const s = await db.staff.findUnique({ where: { id }, select: { code: true, name: true, startDate: true, endDate: true, branch: { select: { code: true } }, moves: { select: { date: true, fromBranch: { select: { code: true } } } } } });
  if (!s) return null;
  const { now, next } = branchOn(s, localDate(new Date()));
  return { Mã: s.code, Tên: s.name, 'Chi nhánh': now.code, 'Lịch chuyển': next && `sang ${next.branch.code} từ ${vn(next.date)}`, 'Ngày vào làm': day(s.startDate), 'Ngày nghỉ việc': day(s.endDate) };
};
const branch: Look<Row> = async (db, { id }) => {
  const b = await db.branch.findUnique({ where: { id }, select: { code: true, name: true } });
  return b && { Mã: b.code, Tên: b.name };
};
const user: Look<Row> = async (db, { id }) => {
  const u = await db.appUser.findUnique({ where: { id }, select: { login: true, name: true, role: true, lockedAt: true } });
  return u && { 'Tên đăng nhập': u.login, Tên: u.name, 'Vai trò': u.role === 'owner' ? 'Chủ công ty' : 'Kế toán', Khóa: u.lockedAt ? 'có' : 'không' };
};
/** What one day of one person counts for. */
const KIND = { full: 'cả ngày', half: 'nửa ngày', off: 'nghỉ' } as const;
const STATUS = { on_time: 'đi làm', late: 'đi trễ', absent: 'vắng', off: 'nghỉ' } as const;
const staffDay: Look<Row> = async (db, { id, p }) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) || Number.isNaN(Date.parse(p.date))) return null;
  const date = new Date(`${p.date}T00:00:00Z`);
  const s = await db.staff.findUnique({ where: { id }, select: { code: true, name: true } });
  if (!s) return null;
  const a = await db.dailyAttendance.findFirst({ where: { staffId: id, date }, select: { status: true, firstIn: true } });
  const k = await db.dayMark.findFirst({ where: { staffId: id, date }, select: { kind: true, choice: true, branch: { select: { code: true } } } });
  const typed = k && k.choice !== 'machine';
  return {
    Mã: s.code, Tên: s.name, 'Trạng thái': a && STATUS[a.status], Công: typed ? KIND[k.kind] : null, 'Làm ở': typed && k.kind !== 'off' ? k.branch.code : null,
    'Giờ vào': a?.firstIn ? a.firstIn.toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }) : null,
  };
};
const closure: Look<Row> = async (db, { id }) => {
  const c = await db.branchClosure.findUnique({ where: { id }, select: { dateFrom: true, dateTo: true, reason: true, branch: { select: { code: true } } } });
  return c && { 'Chi nhánh': c.branch?.code ?? 'tất cả', 'Từ ngày': day(c.dateFrom), 'Đến ngày': day(c.dateTo), 'Lý do': c.reason };
};
/** The rule in force for the same branch (or for all): the save replaces it. */
const rule: Look<Row> = async (db, { body }) => {
  const branchId = typeof body.branchId === 'number' ? body.branchId : null;
  const r = await db.rule.findFirst({ where: { branchId, validTo: null }, orderBy: { validFrom: 'desc' } });
  return r && { 'trễ sau': r.lateAfter, 'cho trễ (phút)': String(r.graceMin), 'về sớm trước': r.earlyBefore, 'áp dụng từ': day(r.validFrom) };
};
const folder: Look<Row> = async (db, { p }) => ({ 'thư mục': (await db.photoFolder.findUnique({ where: { branchId: Number(p.branchId) } }))?.driveId ?? null });
const report: Look<Row> = async (db) => {
  const s = await db.reportSetting.findUnique({ where: { id: 1 } });
  return { 'tự gửi': s?.enabled ? 'bật' : 'tắt', 'giờ gửi': s?.times.join(', ') || null };
};
const alias: Look<string> = async (db, { id }) => (await db.codeAlias.findUnique({ where: { id }, select: { code: true } }))?.code ?? null;
const customer: Look<string> = async (db, { id }) => (await db.customer.findUnique({ where: { id }, select: { phone: true } }))?.phone ?? null;

const message: Look<Row> = async (db, { id }) => {
  const m = await db.customerMessage.findUnique({ where: { id } });
  return m && { Tin: templateOf(m.template).name, 'Gửi sau': waitOf(m.waitN, m.waitUnit), 'Bắt đầu': day(m.startDay), 'Kết thúc': day(m.endDay), 'Tình trạng': m.liveFrom ? 'đang chạy' : 'nháp' };
};
const waitOf = (n: unknown, unit: unknown) => `${str(n)} ${unit === 'day' ? 'ngày' : 'tháng'}`;

const place = (x: { branch: { code: string }; date: Date | null } | null | undefined) => (x ? `${x.branch.code}, ngày ${day(x.date) ?? 'chưa rõ'}` : null);
const PLACE = { select: { date: true, branch: { select: { code: true } } } } as const;
const onPage: Look<string> = async (db, { id }) => place(await db.ledgerPage.findUnique({ where: { id }, ...PLACE }));
const onBill: Look<string> = async (db, { id }) => place(await db.repairBill.findUnique({ where: { id }, ...PLACE }));
const onLine: Look<string> = async (db, { id, body }) => {
  const first: unknown = id || (Array.isArray(body.ids) ? body.ids[0] : 0);
  return typeof first === 'number' && first > 0 ? place((await db.ledgerLine.findUnique({ where: { id: first }, select: { page: PLACE } }))?.page) : null;
};

const named = (row: Row | null) => (row ? `${row.Mã} ${row.Tên}` : '');
const login = (row: Row | null) => row?.['Tên đăng nhập'] ?? '';
const off = (row: Row | null) => (row ? `${row['Chi nhánh']}, ${row['Từ ngày']} đến ${row['Đến ngày']}` : '');
/** "2026-11" → 11/2026. */
const monthOf = (v: unknown) => str(v).split('-').reverse().join('/');
const inOut = (v: unknown) => (v === 'in' ? 'Vào' : 'Ra');

export const ACTIONS: Record<string, Action> = {
  'POST /auth/password': { say: 'đổi mật khẩu của mình' },
  'POST /users': { row: user, say: (c) => `tạo tài khoản ${login(c.row)}` },
  'PUT /users/:id': { row: user, say: (c) => `sửa tài khoản ${login(c.row)}` },
  'POST /users/:id/password': { row: user, say: (c) => `đặt lại mật khẩu của ${login(c.row)}` },
  'POST /users/:id/lock': { row: user, say: (c) => `${c.body.locked ? 'khóa' : 'mở khóa'} tài khoản ${login(c.row)}` },

  'POST /catalog/branches': { row: branch, say: (c) => `thêm chi nhánh ${named(c.row)}` },
  'PUT /catalog/branches/:id': { row: branch, say: (c) => `sửa chi nhánh ${named(c.row)}` },
  'DELETE /catalog/branches/:id': { row: branch, say: (c) => `xóa chi nhánh ${named(c.row)}` },
  'POST /catalog/staff': { row: staff, say: (c) => `thêm nhân viên ${named(c.row)}` },
  'PUT /catalog/staff/:id': { row: staff, say: (c) => `sửa nhân viên ${named(c.row)}` },
  'DELETE /catalog/staff/:id/move': { row: staff, say: (c) => `huỷ lịch chuyển chi nhánh của ${named(c.row)}` },
  'DELETE /catalog/staff/:id': { row: staff, say: (c) => `xóa nhân viên ${named(c.row)}` },
  'POST /catalog/aliases': { say: (c) => `thêm mã phụ ${str(c.body.code)} cho ${c.body.kind === 'branch' ? 'chi nhánh' : 'nhân viên'}` },
  'DELETE /catalog/aliases/:id': { about: alias, say: (c) => `xóa mã phụ ${c.about ?? ''}` },

  'POST /rules': { row: rule, about: (db, c) => shop(db, c.body.branchId), say: (c) => `sửa quy tắc chấm công của ${c.about ?? 'tất cả chi nhánh'}` },
  'DELETE /rules/:id': {
    about: async (db, { id }) => {
      const r = await db.rule.findUnique({ where: { id }, select: { validFrom: true, branch: { select: { code: true } } } });
      return r && `${r.branch?.code ?? 'tất cả chi nhánh'} từ ${day(r.validFrom)}`;
    },
    say: (c) => `xóa quy tắc chấm công sắp tới của ${c.about ?? ''}`,
  },
  'POST /closures': { say: (c) => `thêm lịch nghỉ ${c.body.branchIds ? `${count(c.body.branchIds)} chi nhánh` : 'tất cả chi nhánh'}, ${vn(c.body.dateFrom)} đến ${vn(c.body.dateTo)}` },
  'PUT /closures/:id': { row: closure, say: (c) => `sửa lịch nghỉ ${off(c.row)}` },
  'DELETE /closures/:id': { row: closure, say: (c) => `xóa lịch nghỉ ${off(c.row)}` },
  'POST /summary/rebuild': { say: (c) => `tính lại chấm công ${vn(c.result.from)} đến ${vn(c.result.to)}` },

  'PUT /staff/:id/days/:date': { row: staffDay, say: (c) => `sửa chấm công ${named(c.row)} ngày ${vn(c.p.date)}` },
  'DELETE /staff/:id/days/:date': { row: staffDay, say: (c) => `bỏ sửa chấm công ${named(c.row)} ngày ${vn(c.p.date)}` },
  'POST /uploads': { say: (c) => `nhập file chấm công, ${str(c.result.inserted) || 0} lượt chấm` },
  'POST /uploads/month': { say: (c) => `nhập bảng công tháng ${str(c.result.month).split('-').reverse().join('/')}, ${str(c.result.people) || 0} người${Number(c.result.byMachine) ? `, ${str(c.result.byMachine)} ngày theo máy` : ''}${Number(c.result.byHand) ? `, ${str(c.result.byHand)} ngày sửa trong app` : ''}` },
  'POST /errors/words': { say: (c) => `nhớ chữ "${str(c.body.word)}" là ${inOut(c.body.type)}` },
  'DELETE /errors/words/:word': { say: (c) => `bỏ chữ "${str(c.p.word)}" đã nhớ` },
  'POST /errors/ignore': { say: (c) => `bỏ qua ${str(c.result.ignored) || 0} dòng chấm công` },
  'PATCH /errors/:id': { say: (c) => (c.body.status === 'open' ? 'mở lại 1 dòng chấm công' : 'bỏ qua 1 dòng chấm công') },
  'POST /errors/:id/fix': { say: (c) => `sửa 1 dòng chấm công của ${str(c.body.staff_code)}` },
  'POST /sources/keys': { say: (c) => `tạo khóa cho máy chấm công "${str(c.body.name)}"` },
  'DELETE /sources/keys/:id': { about: async (db, { id }) => (await db.apiKey.findUnique({ where: { id }, select: { name: true } }))?.name ?? null, say: (c) => `thu hồi khóa máy chấm công "${c.about ?? ''}"` },

  'PUT /photos/folders/:branchId': { row: folder, about: (db, c) => shop(db, Number(c.p.branchId)), say: (c) => `đổi thư mục ảnh của ${c.about ?? ''}` },
  'POST /photos/folders/:branchId/scan': { about: (db, c) => shop(db, Number(c.p.branchId)), say: (c) => `bấm quét ảnh của ${c.about ?? ''}, thêm ${str(c.result.added) || 0} ảnh` },
  'PUT /photos/:id/kind': { say: (c) => `xếp loại 1 ảnh: ${c.body.kind === 'so_thu' ? 'sổ thu' : c.body.kind === 'hoa_don' ? 'hóa đơn' : 'bỏ qua'}` },
  'POST /photos/scan': { say: (c) => `bấm quét ảnh, thêm ${str(c.result.added) || 0} ảnh` },
  'POST /ledger/uploads': { say: (c) => (c.result.added === false ? 'tải lên 1 ảnh đã có' : 'tải lên 1 ảnh sổ thu, hóa đơn') },
  'POST /ledger/photos/:id/type': { say: 'bắt đầu gõ tay 1 trang sổ thu' },
  'POST /ledger/pages/:id/lines': { about: onPage, say: (c) => `gõ thêm 1 dòng sổ thu ${c.about ?? ''}` },
  'POST /ledger/pages/:id/untype': { about: onPage, say: (c) => `thôi gõ tay trang sổ thu ${c.about ?? ''}` },
  'PUT /ledger/pages/:id/date': { row: async (db, { id }) => ({ ngày: day((await db.ledgerPage.findUnique({ where: { id }, select: { date: true } }))?.date) }), about: onPage, say: (c) => `đổi ngày trang sổ thu ${c.about?.split(',')[0] ?? ''}${c.result.counted ? `, ${str(c.result.counted)} dòng khớp tự được tính` : ''}` },
  'POST /ledger/lines/confirm': { about: onLine, say: (c) => `duyệt ${count(c.body.ids)} dòng sổ thu ${c.about ?? ''}` },
  'POST /ledger/lines/:id/confirm': { about: onLine, say: (c) => `sửa và duyệt 1 dòng sổ thu ${c.about ?? ''}` },
  'POST /ledger/lines/remove': { about: onLine, say: (c) => `bỏ ${count(c.body.ids)} dòng sổ thu ${c.about ?? ''}` },
  'POST /ledger/lines/:id/remove': { about: onLine, say: (c) => `bỏ 1 dòng sổ thu ${c.about ?? ''}` },
  'POST /ledger/lines/:id/reopen': { about: onLine, say: (c) => `mở lại 1 dòng sổ thu ${c.about ?? ''}` },
  'PUT /ledger/bills/:id': { about: onBill, say: (c) => `sửa 1 hóa đơn ${c.about ?? ''}` },
  'POST /ledger/bills/:id/remove': { about: onBill, say: (c) => `bỏ 1 hóa đơn ${c.about ?? ''}` },
  'POST /ledger/bills/:id/reopen': { about: onBill, say: (c) => `mở lại 1 hóa đơn ${c.about ?? ''}` },

  'POST /customers': { say: (c) => `thêm khách ${str(c.body.phone)}` },
  'PUT /customers/:id': { about: customer, say: (c) => `đổi tên khách ${c.about ?? ''}` },
  'POST /customers/:id/bikes': { about: customer, say: (c) => `thêm xe cho khách ${c.about ?? ''}` },
  'DELETE /customers/:id': { about: customer, say: (c) => `xóa khách ${c.about ?? ''}` },

  'POST /messages': { say: (c) => `thêm tin nhắn khách "${templateOf(str(c.body.template)).name}", sau ${waitOf(c.body.waitN, c.body.waitUnit)}` },
  'PUT /messages/:id': { row: message, say: (c) => `sửa tin nhắn khách "${c.row?.Tin ?? ''}"` },
  'POST /messages/:id/run': { row: message, say: (c) => `cho chạy tin nhắn khách "${c.row?.Tin ?? ''}", từ ${vn(c.result.liveFrom)}` },
  'POST /messages/:id/stop': { row: message, say: (c) => `chuyển tin nhắn khách "${c.row?.Tin ?? ''}" về nháp` },
  'PUT /messages/:id/next/:customerId': { row: message, say: (c) => `${c.body.send ? 'cho lại 1 khách vào' : 'bỏ 1 khách khỏi'} lần gửi tới của tin "${c.row?.Tin ?? ''}"` },
  'POST /messages/stops': { say: 'ngừng gửi tin cho 1 khách' },
  'DELETE /messages/stops/:id': { about: customer, say: (c) => `gửi tin lại cho khách ${c.about ?? ''}` },

  // Never an amount: the log is read by whoever looks for a fault.
  'PUT /payroll/:month/lines': { say: (c) => (c.result.name ? `sửa lương tháng ${monthOf(c.p.month)} của ${str(c.result.name)}` : `nhập bảng lương tháng ${monthOf(c.p.month)}, ${str(c.result.people) || 0} người`) },
  'PUT /payroll/:month/rule': { say: (c) => `sửa cách tính lương từ tháng ${monthOf(c.p.month)}` },
  'POST /payroll/:month/close': { say: (c) => `chốt lương tháng ${monthOf(c.p.month)}` },
  'DELETE /payroll/:month/close': { say: (c) => `mở lại lương tháng ${monthOf(c.p.month)}` },

  'PUT /reports/settings': { row: report, say: 'sửa thông báo Zalo' },
  'POST /reports/receivers/code': { say: 'tạo mã nối người nhận Zalo' },
  'DELETE /reports/receivers/:id': { about: async (db, { id }) => (await db.reportReceiver.findUnique({ where: { id }, select: { name: true } }))?.name ?? null, say: (c) => `bỏ người nhận Zalo ${c.about ?? ''}` },
  'POST /reports/test': { say: 'gửi thử thông báo Zalo' },
};

/** Requests that are not a GET but change nothing a person decided (a login too; a failed one is still written, see log.http.ts), or are listed elsewhere (what machines send: "Nhật ký nhận dữ liệu"). */
export const NOT_LOGGED = ['POST /auth/login', 'POST /auth/logout', 'POST /auth/demo', 'POST /uploads/preview', 'POST /uploads/from-link', 'POST /payroll/preview', 'POST /rules/preview', 'POST /assistant/ask', 'POST /assistant/listen', 'POST /ingest/attendance', 'POST /zalo/webhook', 'POST /ledger/uploads/read', 'POST /log/browser'];

/** They wait for Google, OpenAI or Zalo, or take a big file: long is normal. */
export const MAY_BE_SLOW = ['POST /assistant/ask', 'POST /assistant/listen', 'POST /photos/scan', 'POST /photos/folders/:branchId/scan', 'GET /photos/folders', 'GET /ledger/photos/:id', 'POST /ledger/uploads', 'POST /uploads', 'POST /uploads/preview', 'POST /uploads/from-link', 'POST /uploads/month', 'POST /payroll/preview', 'POST /ingest/attendance', 'POST /reports/test', 'GET /reports/settings', 'POST /reports/receivers/code', 'POST /zalo/webhook', 'POST /summary/rebuild'];

export function changesOf(was: Row | null, now: Row | null): Change[] {
  return Object.keys({ ...was, ...now })
    .map((what) => ({ what, from: was?.[what] ?? null, to: now?.[what] ?? null }))
    .filter((c) => c.from !== c.to);
}
