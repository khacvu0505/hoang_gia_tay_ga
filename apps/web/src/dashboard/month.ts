// Báo cáo tháng of Chấm công: types and the lines of its Excel file.
import type { Cell, SheetData } from '../sales/xlsx';

export type MonthPerson = {
  staffId: number; code: string; name: string;
  branches: string;
  work: number; // half days as 0,5; the days at other branches are in it
  away: number;
  awayAt: { code: string; days: number }[];
  half: number; off: number; late: number; absent: number;
  noData: number; // their branch sent nothing that day: nobody knows
};
export type Helper = { staffId: number; code: string; name: string; branch: string; days: number };
export type MonthData = { month: string; people: MonthPerson[]; helpers: Helper[]; emptyDays: string[] };

export const vnNumber = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
export const monthLabel = (month: string) => month.split('-').reverse().join('/');
/** "CN01, CN05" (moved during the month) → "394 Nguyễn Chí Thanh và 702 Nguyễn Đình Chiểu". A code nobody knows stays a code. */
export const placesOf = (codes: string, streets: Map<string, string>) => codes.split(', ').map((c) => streets.get(c) ?? c).join(' và ');
/** Who worked at another branch, the longest first. */
export const awayFirst = (people: MonthPerson[]) => people.filter((p) => p.away > 0).sort((a, b) => b.away - a.away);

/** 2026-10-01, 02, 03, 07 → "01/10 đến 03/10, 07/10". */
export function dayRanges(days: string[]): string {
  const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const runs: [string, string][] = [];
  for (const d of days) {
    const last = runs.at(-1);
    if (last && Date.parse(d) - Date.parse(last[1]) === 86_400_000) last[1] = d;
    else runs.push([d, d]);
  }
  return runs.map(([a, b]) => (a === b ? dm(a) : `${dm(a)} đến ${dm(b)}`)).join(', ');
}

export function monthSheets(data: MonthData, where: string): SheetData[] {
  const heads = (...names: string[]): Cell[] => names.map((bold) => ({ bold }));
  const notes = [
    'Công: cả ngày là 1, nửa ngày là 0,5. Đã gồm ngày làm ở chi nhánh khác.',
    ...(data.emptyDays.length ? [`Chưa có dữ liệu: ${dayRanges(data.emptyDays)}.`] : []),
  ];
  const sheets: SheetData[] = [
    {
      name: 'Công tháng',
      widths: [12, 28, 14, 10, 20, 26, 10, 10, 10, 10, 18],
      rows: [
        [{ bold: `Chấm công tháng ${monthLabel(data.month)}, ${where}` }],
        ...notes.map((n): Cell[] => [n]),
        [],
        heads('Mã', 'Họ tên', 'Chi nhánh', 'Công', 'Ở chi nhánh khác', 'Làm ở', 'Nghỉ', 'Nửa ngày', 'Trễ', 'Vắng', 'Chưa có dữ liệu'),
        ...data.people.map((p): Cell[] => [p.code, p.name, p.branches, p.work, p.away, p.awayAt.map((a) => `${a.code}: ${vnNumber(a.days)}`).join(', '), p.off, p.half, p.late, p.absent, p.noData]),
      ],
    },
  ];
  if (data.helpers.length)
    sheets.push({ name: 'Tới hỗ trợ', widths: [12, 28, 14, 10], rows: [heads('Mã', 'Họ tên', 'Chi nhánh', 'Số công'), ...data.helpers.map((h): Cell[] => [h.code, h.name, h.branch, h.days])] });
  return sheets;
}
