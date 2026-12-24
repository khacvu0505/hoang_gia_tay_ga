// Duyệt sổ thu: the calls, the words for each reason, and small sums. Money is in đồng, also on screen (user, 23/12); the paper writes thousands.
import { api, apiUrl } from '../api';
import { phoneText } from '../customers/customers';

export type Status = 'draft' | 'confirmed' | 'removed';
export type Bill = { id: number; photoId: number | null; serial: string | null; date: string | null; plate: string | null; phone: string | null; bike: string | null; customerName: string | null; total: number | null; notes: string | null; status: Status; reasons: string[]; items: { no: number; work: string | null; amount: number | null }[] };
/** `near`: with reason other_phone, the known customer with this plate and almost this phone. */
export type Line = { id: number; rowNo: number; plate: string | null; phone: string | null; bike: string | null; work: string | null; isBill: boolean; cash: number | null; transfer: number | null; status: Status; reasons: string[]; customerId: number | null; bill: Bill | null; near?: { phone: string; bike: string | null } | null };
type Branch = { code: string; name: string };
export type PageRow = { id: number; branch: Branch; date: string | null; uploadedAt: string; draft: number; confirmed: number; draftMoney: number; confirmedMoney: number };
export type LooseBill = Bill & { branch: Branch };
export type Page = { id: number; branch: Branch; photoId: number; date: string | null; uploadedAt: string; written: { cash: number | null; transfer: number | null; income: number | null; expense: number | null }; lines: Line[]; freeBills: Bill[] };
export type LineBody = Pick<Line, 'plate' | 'phone' | 'bike' | 'work' | 'cash' | 'transfer'> & { billId: number | null };

export const loadPages = () => api<{ pages: PageRow[]; bills: LooseBill[] }>('/ledger/pages');
export const loadPage = (id: number) => api<Page>(`/ledger/pages/${id}`);
export const setPageDate = (id: number, date: string) => api(`/ledger/pages/${id}/date`, { method: 'PUT', json: { date } });
export const confirmLine = (id: number, json: LineBody) => api(`/ledger/lines/${id}/confirm`, { method: 'POST', json });
export const confirmLines = (ids: number[]) => api('/ledger/lines/confirm', { method: 'POST', json: { ids } });
export const removeLine = (id: number) => api(`/ledger/lines/${id}/remove`, { method: 'POST' });
export const reopenLine = (id: number) => api(`/ledger/lines/${id}/reopen`, { method: 'POST' });
/** Money in đồng. Never revenue by itself: the sổ thu line still has to be approved. */
export const saveBill = (id: number, bill: Pick<Bill, 'items' | 'notes'>) => api(`/ledger/bills/${id}`, { method: 'PUT', json: bill });
export const removeBill = (id: number) => api(`/ledger/bills/${id}/remove`, { method: 'POST' });
export type PhotoKind = 'so_thu' | 'hoa_don';
/** Which paper a photo shows; it is then read again as that one. Owner only. */
export const setPhotoKind = (photoId: number, kind: PhotoKind | 'skip') => api(`/photos/${photoId}/kind`, { method: 'PUT', json: { kind } });
export const photoUrl = (photoId: number) => apiUrl(`/ledger/photos/${photoId}`);

/** Reasons that are about the whole page: shown once on top, not on every line. */
const PAGE_REASONS: Record<string, string> = {
  page_total: 'Cộng các dòng không khớp với số tổng ghi trong sổ. Có thể một số tiền bị đọc sai.',
  page_date: 'Không đọc được ngày, hoặc ngày trên sổ không hợp với ngày gửi ảnh. Hãy kiểm tra lại ngày.',
  page_twice: 'Trang này có vẻ đã được gửi rồi. Nếu đúng là trùng, hãy bỏ các dòng để không tính tiền hai lần.',
};
export const LINE_REASONS: Record<string, string> = {
  no_plate: 'Thiếu biển số',
  no_phone: 'Thiếu số điện thoại',
  bad_phone: 'Số điện thoại sai: phải đủ 10 số, bắt đầu bằng 0',
  no_amount: 'Thiếu số tiền',
  unclear: 'Chữ khó đọc, hãy so với ảnh',
  no_bill: 'Thiếu ảnh hóa đơn',
  two_bills: 'Có hai hóa đơn giống nhau, hãy chọn đúng một cái',
  bill_plate: 'Khác biển số trên hóa đơn',
  bill_phone: 'Khác số điện thoại trên hóa đơn',
  bill_amount: 'Khác số tiền trên hóa đơn',
  bill_date: 'Khác ngày trên hóa đơn',
  bill_total: 'Các món trên hóa đơn cộng lại không bằng tổng ghi trên đó',
  bill_edited: 'Giá trên hóa đơn đã sửa tay, hãy so với ảnh rồi duyệt',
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

export const pageReasons = (lines: Line[]) => Object.keys(PAGE_REASONS).filter((r) => lines.some((l) => l.status === 'draft' && l.reasons.includes(r))).map((r) => PAGE_REASONS[r]);
export const lineReasons = (l: Pick<Line, 'reasons' | 'bill' | 'near'>) =>
  l.reasons
    .filter((r) => !(r in PAGE_REASONS))
    .map((r) => {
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
/** For a line with nothing wrong of its own: what about the page holds it back. */
export function waitText(l: Pick<Line, 'reasons'>): string {
  if (l.reasons.includes('page_twice')) return 'Kiểm tra trang gửi trùng';
  if (l.reasons.includes('page_total')) return 'Kiểm tra số tiền: trang cộng không khớp';
  if (l.reasons.includes('page_date')) return 'Chỉ cần kiểm tra ngày';
  return 'Chờ duyệt';
}

/** Reasons that do not put the money in doubt: the person checks the day once for the page, and the money comes from the sổ thu, not from the hóa đơn. */
const HARMLESS = ['page_date', 'no_bill'];
/** Clearly read: may be approved together. A line someone opened again (no reasons left) is theirs to finish. */
export const isClear = (l: Pick<Line, 'status' | 'reasons'>) => l.status === 'draft' && l.reasons.length > 0 && l.reasons.every((r) => HARMLESS.includes(r));
/** The lines to show: those that need a look, then the clear ones, then the settled ones. A total that adds up by now (an amount was corrected) is not a reason any more. */
export function linesToShow(p: Page): Line[] {
  const adds = totals(p).every((t) => t.same);
  const rank = (l: Line) => (l.status !== 'draft' ? 2 : isClear(l) ? 1 : 0);
  return p.lines.map((l) => (adds ? { ...l, reasons: l.reasons.filter((r) => r !== 'page_total') } : l)).sort((a, b) => rank(a) - rank(b) || a.rowNo - b.rowNo);
}

/** What the lines add up to now, next to what the paper says. Removed lines are left out. */
export function totals(p: Page) {
  const live = p.lines.filter((l) => l.status !== 'removed');
  const cash = live.reduce((t, l) => t + (l.cash ?? 0), 0);
  const transfer = live.reduce((t, l) => t + (l.transfer ?? 0), 0);
  return [
    { label: 'Tiền mặt', sum: cash, written: p.written.cash },
    { label: 'Chuyển khoản', sum: transfer, written: p.written.transfer },
    { label: 'Tổng thu', sum: cash + transfer, written: p.written.income },
  ].map((t) => ({ ...t, same: t.sum === (t.written ?? 0) }));
}

export const billLabel = (b: Bill) => [`Số ${b.serial ?? '?'}`, b.plate ?? 'không rõ biển', b.phone, `${dong(b.total)}`].filter(Boolean).join(' · ');
