// Picks the likely column for each field from the headers the API found in the file.

const ALIASES: Record<string, string[]> = {
  staff_code: ['staff_code', 'ma_nv', 'mã nv', 'ma nv', 'mã nhân viên', 'employee', 'emp_code', 'user_id', 'id'],
  branch_code: ['branch_code', 'ma_cn', 'mã cn', 'chi nhánh', 'chi nhanh', 'branch', 'store'],
  punch_time: ['punch_time', 'thời gian', 'thoi gian', 'giờ chấm', 'gio cham', 'time', 'datetime', 'checktime'],
  type: ['type', 'loại', 'loai', 'in/out', 'trạng thái', 'status', 'checktype'],
};

/** Best guess of which header holds each field. */
export function guessMapping(headers: string[]): Record<string, string | undefined> {
  const norm = (s: string) => s.normalize('NFC').trim().toLowerCase();
  const out: Record<string, string | undefined> = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    out[field] = headers.find((h) => names.includes(norm(h)));
  }
  return out;
}
