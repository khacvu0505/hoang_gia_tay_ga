// Duyệt sổ thu: the calls, the words for each reason, and small sums. Money is in đồng, also on screen (user, 23/12); the paper writes thousands.
import { api, apiUrl } from '../api';
import { phoneText } from '../customers/customers';

export type Status = 'draft' | 'confirmed' | 'removed';
export type Bill = { id: number; photoId: number | null; serial: string | null; date: string | null; plate: string | null; phone: string | null; bike: string | null; customerName: string | null; total: number | null; notes: string | null; status: Status; reasons: string[]; items: { no: number; work: string | null; amount: number | null }[] };
/** What the software filled in (`from` null) or corrected by itself, on the sổ thu line or on its hóa đơn. */
export type Auto = { on: 'line' | 'bill'; what: string; from: string | null; to: string };
/** `unsurePlate`: what the hóa đơn was read as, when the plate of the sổ thu was taken instead and nobody has looked yet. `before`: with reason changed, the line of the page sent before. `near`: with reason other_phone, the known customer with this plate and almost this phone. */
export type Line = { id: number; rowNo: number; plate: string | null; phone: string | null; bike: string | null; work: string | null; isBill: boolean; cash: number | null; transfer: number | null; status: Status; reasons: string[]; customerId: number | null; bill: Bill | null; near?: { phone: string; bike: string | null } | null; before?: { id: number; amount: number } | null; auto?: Auto[]; unsurePlate?: string | null };
type Branch = { code: string; name: string };
export type PageRow = { id: number; branch: Branch; byHand: boolean; date: string | null; uploadedAt: string; draft: number; confirmed: number; draftMoney: number; confirmedMoney: number; same: boolean };
export type LooseBill = Bill & { branch: Branch };
/** `byHand`: a person types this page from its photo. `twin`: then, another page of the same store and day. `sentBefore`: the page this one repeats. */
/** Hóa đơn of lines on this page that came in at another branch; `pageId`: the sổ thu page they are on there. */
export type Elsewhere = { branch: string; pageId: number | null; date: string | null; lineIds: number[] };
export type Page = { id: number; branch: Branch; photoId: number; byHand: boolean; twin: number | null; sentBefore: { id: number; date: string | null; uploadedAt: string } | null; elsewhere: Elsewhere[]; date: string | null; uploadedAt: string; written: { cash: number | null; transfer: number | null; income: number | null; expense: number | null }; lines: Line[]; freeBills: Bill[] };
export type LineBody = Pick<Line, 'plate' | 'phone' | 'bike' | 'work' | 'cash' | 'transfer'> & { billId: number | null; replaces?: number };

/** Every page that waits, the newest that are done, and the newest hóa đơn without a line (`billsTotal`: how many there are in all). `removedBills`: the newest that a person left out. */
export type Pages = { pages: PageRow[]; bills: LooseBill[]; billsTotal: number; removedBills: LooseBill[] };
export const loadPages = () => api<Pages>('/ledger/pages');
/** Work first, then the newest day, then CN01 to CN22. */
export const inOrder = (pages: PageRow[]) => {
  const open = (p: PageRow) => Number(p.draft > 0 || (p.byHand && !p.confirmed && !p.same));
  return [...pages].sort((a, b) => open(b) - open(a) || (b.date ?? '').localeCompare(a.date ?? '') || a.branch.code.localeCompare(b.branch.code) || b.id - a.id);
};
/** The next page with waiting lines, in the order of the list; of one branch when the person chose one. */
export const nextWaiting = (pages: PageRow[], id: number, branch: string | null) => inOrder(pages).find((p) => p.draft > 0 && p.id !== id && (branch === null || p.branch.code === branch)) ?? null;
export const loadPage = (id: number) => api<Page>(`/ledger/pages/${id}`);
export const setPageDate = (id: number, date: string) => api<{ counted?: number }>(`/ledger/pages/${id}/date`, { method: 'PUT', json: { date } });
export const confirmLine = (id: number, json: LineBody) => api(`/ledger/lines/${id}/confirm`, { method: 'POST', json });
export const confirmLines = (ids: number[]) => api('/ledger/lines/confirm', { method: 'POST', json: { ids } });
/** Gõ tay sổ thu: makes the page of a photo that was not read, or finds it. */
export const typePage = (photoId: number) => api<{ id: number }>(`/ledger/photos/${photoId}/type`, { method: 'POST' });
export const addLine = (pageId: number, json: LineBody & { rowNo: number }) => api(`/ledger/pages/${pageId}/lines`, { method: 'POST', json });
export const untypePage = (pageId: number) => api(`/ledger/pages/${pageId}/untype`, { method: 'POST' });
/** The empty line under a page typed by hand. */
export const newLine = (lines: Line[]): Line => ({ id: 0, rowNo: Math.max(0, ...lines.map((l) => l.rowNo)) + 1, plate: null, phone: null, bike: null, work: null, isBill: false, cash: null, transfer: null, status: 'draft', reasons: [], customerId: null, bill: null });
export const removeLine = (id: number) => api(`/ledger/lines/${id}/remove`, { method: 'POST' });
export const removeLines = (ids: number[]) => api('/ledger/lines/remove', { method: 'POST', json: { ids } });
export const reopenLine = (id: number) => api(`/ledger/lines/${id}/reopen`, { method: 'POST' });
/** Money in đồng. Never revenue by itself: the sổ thu line still has to be approved. */
export const saveBill = (id: number, bill: Pick<Bill, 'items' | 'notes'> & Partial<Pick<Bill, 'date' | 'plate'>>) => api(`/ledger/bills/${id}`, { method: 'PUT', json: bill });

/** The day and the plate, only when they were changed: what was read stays as it is, also when it looks odd. A text = what is wrong. */
export function billFix(b: Pick<Bill, 'date' | 'plate'>, date: string | null, plate: string): Partial<Pick<Bill, 'date' | 'plate'>> | string {
  const typed = plate.replace(/[\s.-]/g, '') || null;
  if (typed !== b.plate && typed !== null && !/^\d{4,5}$/.test(typed)) return 'Biển số cần 4 hoặc 5 số cuối.';
  return { ...(date !== b.date && { date }), ...(typed !== b.plate && { plate: typed }) };
}
export const removeBill = (id: number) => api(`/ledger/bills/${id}/remove`, { method: 'POST' });
export const reopenBill = (id: number) => api(`/ledger/bills/${id}/reopen`, { method: 'POST' });
export type PhotoKind = 'so_thu' | 'hoa_don';
/** Which paper a photo shows; it is then read again as that one. */
export const setPhotoKind = (photoId: number, kind: PhotoKind | 'skip') => api(`/photos/${photoId}/kind`, { method: 'PUT', json: { kind } });
export const photoUrl = (photoId: number) => apiUrl(`/ledger/photos/${photoId}`);

/** The branches do not write a total on the page (user, 24/12), so this is normal: never shown, and it holds no line back. */
const NO_TOTAL = 'no_total';
/** Normal, so never said (user, 24/12). A missing phone is seen in the column of the customer. */
const UNSAID = [NO_TOTAL, 'no_phone'];
/** Reasons that are about the whole page: shown once on top, not on every line. */
const PAGE_REASONS: Record<string, string> = {
  page_total: 'Cộng các dòng không khớp với số tổng ghi trong sổ. Có thể một số tiền bị đọc sai.',
  page_date: 'Không đọc được ngày, hoặc ngày trên sổ không hợp với ngày gửi ảnh. Hãy kiểm tra lại ngày.',
  page_twice: 'Trang này giống một trang đã gửi trước. Nếu đúng là trùng thì bấm Bỏ cả trang. Nếu không trùng thì xem lại ngày.',
};
export const LINE_REASONS: Record<string, string> = {
  already: 'Đã có ở trang gửi trước',
  changed: 'Khác số tiền ở trang gửi trước',
  new_line: 'Dòng mới, trang gửi trước chưa có',
  no_plate: 'Thiếu biển số',
  // Only on lines saved before 24/12: such a number now counts as none.
  bad_phone: 'Số điện thoại không đúng: cần 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09',
  no_amount: 'Thiếu số tiền',
  big_amount: 'Số tiền lớn bất thường, hãy so với ảnh',
  unclear: 'Chữ khó đọc, hãy so với ảnh',
  no_bill: 'Thiếu ảnh hóa đơn',
  two_bills: 'Có hai hóa đơn giống nhau, hãy chọn đúng một cái',
  bill_plate: 'Khác biển số trên hóa đơn',
  bill_phone: 'Khác số điện thoại trên hóa đơn',
  bill_amount: 'Khác số tiền trên hóa đơn',
  bill_date: 'Khác ngày trên hóa đơn',
  bill_date_unsure: 'Không đọc chắc ngày hóa đơn, hãy xem ảnh rồi điền',
  bill_total: 'Các món trên hóa đơn cộng lại không bằng tổng ghi trên đó',
  bill_unread: 'Có số tiền trên hóa đơn không đọc được, hãy xem ảnh',
  bill_edited: 'Hóa đơn đã sửa tay, hãy so với ảnh rồi duyệt',
  readings_differ: 'Phần mềm đọc hai lần ra khác nhau, hãy so với ảnh',
  other_phone: 'Số điện thoại gần giống số cũ của xe này, hãy so với ảnh',
  not_in_ledger: 'Không có trong sổ thu',
};

export const moneyOf = (l: Pick<Line, 'cash' | 'transfer'>) => (l.cash ?? 0) + (l.transfer ?? 0);
/** 3600000 → "3.600.000". */
export const dong = (n: number | null) => (n === null ? '–' : n.toLocaleString('vi-VN'));
/**
 * What a person typed → đồng. The paper says 3229 for 3.229.000, and people copy it like that. Nothing costs under 10.000 đ,
 * and amounts are whole thousands, so anything else is the short way. Only 10000, 11000 … can be read both ways: those stay as typed.
 */
export const fullDong = (n: number | null) => (n !== null && (n < 10_000 || n % 1000 !== 0) ? n * 1000 : n);

/** `sentBefore`: how the page this one repeats is called, when it is known. */
export const pageReasons = (lines: Line[], sentBefore: string | null = null) =>
  Object.keys(PAGE_REASONS)
    .filter((r) => lines.some((l) => l.status === 'draft' && l.reasons.includes(r)))
    .map((r) => (r === 'page_twice' && sentBefore ? PAGE_REASONS[r].replace('một trang đã gửi trước', `trang ${sentBefore}`) : PAGE_REASONS[r]));
export const lineReasons = (l: Pick<Line, 'reasons' | 'bill' | 'near' | 'before'>) =>
  l.reasons
    .filter((r) => !(r in PAGE_REASONS) && !UNSAID.includes(r))
    .map((r) => {
      if (r === 'changed' && l.before) return `Trang gửi trước ghi ${dong(l.before.amount)}`;
      const other = r === 'other_phone' ? l.near && ['số cũ ' + phoneText(l.near.phone), l.near.bike].filter(Boolean).join(', ') : l.bill && onBill(r, l.bill);
      return (LINE_REASONS[r] ?? r) + (other ? ` (${other})` : '');
    });
/** What the hóa đơn says, so the two can be compared without opening it. */
function onBill(reason: string, b: Bill): string | null {
  if (reason === 'bill_plate') return b.plate;
  if (reason === 'bill_phone') return b.phone;
  if (reason === 'bill_amount') return b.total === null ? null : dong(b.total);
  if (reason === 'bill_date') return b.date && b.date.split('-').reverse().join('/');
  return null;
}
/** Said once for the page: why lines wait although nothing is wrong with them. */
export function unprovedText(lines: Pick<Line, 'id' | 'status' | 'reasons' | 'bill'>[], elsewhere: Elsewhere[] = []): string | null {
  const said = new Set(elsewhere.flatMap((e) => e.lineIds));
  const n = lines.filter((l) => !said.has(l.id) && l.status === 'draft' && !l.bill && l.reasons.includes(NO_TOTAL)).length;
  return n ? `${n} dòng chờ duyệt vì trang không ghi Tổng thu và chưa có ảnh hóa đơn để đối chiếu số tiền. Xem ảnh thấy đúng thì duyệt.` : null;
}
/** The hóa đơn was sent, but to another branch: said instead of "chưa có ảnh hóa đơn". */
export const elsewhereText = (e: Elsewhere) => `Hóa đơn của ${e.lineIds.length} dòng bị trùng: đã gửi ở ${e.branch}${e.date ? `, sổ thu ngày ${e.date.split('-').reverse().join('/')}` : ''}, cùng biển số và số tiền. Kiểm tra có gửi nhầm chi nhánh không. Duyệt ở cả hai nơi thì tiền bị tính hai lần.`;
/** For a line with nothing wrong of its own: what about the page holds it back. */
export function waitText(l: Pick<Line, 'reasons'>): string {
  if (l.reasons.includes('page_twice')) return 'Kiểm tra trang gửi trùng';
  if (l.reasons.includes('page_total')) return 'Kiểm tra số tiền: trang cộng không khớp';
  if (l.reasons.includes('page_date')) return 'Chỉ cần kiểm tra ngày';
  return 'Chờ duyệt';
}

/**
 * Reasons that do not put the money in doubt: the person checks the day once for the page, and the money comes from the sổ thu, not from the hóa đơn.
 * No phone is normal too (user, 24/12): the line counts, only no customer is made from it.
 */
const HARMLESS = ['page_date', 'no_bill', 'new_line', 'no_phone', NO_TOTAL];
/** The words of a line in two parts: what to look at, and what is only good to know. */
export function notes(l: Parameters<typeof lineReasons>[0] & Pick<Line, 'status'>): { look: string[]; know: string[] } {
  const of = (harmless: boolean) => lineReasons({ ...l, reasons: l.reasons.filter((r) => HARMLESS.includes(r) === harmless) });
  const [look, know] = [of(false), of(true)];
  // Something about the page can hold a line back that has nothing wrong of its own.
  return { look: look.length || (isClear(l) && know.length) ? look : [waitText(l)], know };
}
export const plateText = (l: Pick<Line, 'plate' | 'unsurePlate'>) => `Biển số lấy theo sổ thu: ${l.plate}. Hóa đơn đọc ra ${l.unsurePlate}, hãy xem ảnh.`;
/** Without the plate when `plateText` says it already. */
export const autoShown = (l: Pick<Line, 'auto' | 'unsurePlate'>) => (l.auto ?? []).filter((a) => !(l.unsurePlate && a.on === 'bill' && a.what === 'plate'));
const FIELD: Record<string, string> = { plate: 'biển số', phone: 'số điện thoại', bike: 'loại xe', date: 'ngày' };
/** "Đã tự sửa biển số hóa đơn: 10007 → 10001". */
export const autoText = ({ on, what, from, to }: Auto) => {
  const say = (v: string) => (what === 'date' ? v.split('-').reverse().join('/') : what === 'phone' ? phoneText(v) : v);
  return `${from ? 'Đã tự sửa' : 'Đã tự điền'} ${FIELD[what] ?? what} ${on === 'bill' ? 'hóa đơn' : 'sổ thu'}: ${from ? `${say(from)} → ` : ''}${say(to)}`;
};

/** Clearly read: may be approved together. A line someone opened again (no reasons left) is theirs to finish. */
export const isClear = (l: Pick<Line, 'status' | 'reasons'>) => l.status === 'draft' && l.reasons.length > 0 && l.reasons.every((r) => HARMLESS.includes(r));
/** The lines to show: those that need a look, then the clear ones, then the settled ones. A total that adds up by now (an amount was corrected) is not a reason any more. */
export function linesToShow(p: Page): Line[] {
  const none = !hasTotals(p);
  const adds = !none && totals(p).every((t) => t.same);
  const rank = (l: Line) => (l.status !== 'draft' ? 2 : isClear(l) ? 1 : 0);
  return p.lines.map((l) => (adds ? { ...l, reasons: l.reasons.filter((r) => r !== 'page_total') } : none ? { ...l, reasons: l.reasons.map((r) => (r === 'page_total' ? NO_TOTAL : r)) } : l)).sort((a, b) => rank(a) - rank(b) || a.rowNo - b.rowNo);
}

/** False: no total was read at all, so there is nothing to compare with. That is not the same as a wrong sum. */
export const hasTotals = ({ written: w }: Pick<Page, 'written'>) => [w.cash, w.transfer, w.income].some((n) => n !== null);

/** What the lines add up to now, next to what the paper says. A total that is not written cannot be wrong. Removed lines are left out. */
export function totals(p: Page) {
  // A line left out because it was sent before is on this paper too.
  const live = p.lines.filter((l) => l.status !== 'removed' || l.reasons.includes('already'));
  const cash = live.reduce((t, l) => t + (l.cash ?? 0), 0);
  const transfer = live.reduce((t, l) => t + (l.transfer ?? 0), 0);
  return [
    { label: 'Tiền mặt', sum: cash, written: p.written.cash },
    { label: 'Chuyển khoản', sum: transfer, written: p.written.transfer },
    { label: 'Tổng thu', sum: cash + transfer, written: p.written.income },
  ].map((t) => ({ ...t, same: t.written === null || t.sum === t.written }));
}

export const billLabel = (b: Bill) => [`Số ${b.serial ?? '?'}`, b.plate ?? 'không rõ biển', b.phone, `${dong(b.total)}`].filter(Boolean).join(' · ');
