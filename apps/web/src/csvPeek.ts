// Reads only the start of a CSV in the browser, to show headers and a preview before upload.
// The server does the real parsing; this is just for picking columns.

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) out.push(cur.trim()), (cur = '');
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

export async function peekCsv(file: File, previewRows = 5): Promise<{ headers: string[]; rows: string[][] }> {
  const text = (await file.slice(0, 64 * 1024).text()).replace(/^﻿/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return { headers: [], rows: [] };
  const first = lines[0];
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
  return {
    headers: splitLine(first, sep),
    // The last line may be cut by the 64 KB slice, so it is never shown.
    rows: lines.slice(1, Math.min(lines.length - 1, previewRows + 1)).map((l) => splitLine(l, sep)),
  };
}

const ALIASES: Record<string, string[]> = {
  staff_code: ['staff_code', 'ma_nv', 'mã nv', 'ma nv', 'mã nhân viên', 'employee', 'emp_code', 'user_id', 'id'],
  branch_code: ['branch_code', 'ma_cn', 'mã cn', 'chi nhánh', 'chi nhanh', 'branch', 'store'],
  punch_time: ['punch_time', 'thời gian', 'thoi gian', 'giờ chấm', 'gio cham', 'time', 'datetime', 'checktime'],
  type: ['type', 'loại', 'loai', 'in/out', 'trạng thái', 'status', 'checktype'],
};

/** Best guess of which header holds each field. */
export function guessMapping(headers: string[]): Record<string, string | undefined> {
  const norm = (s: string) => s.trim().toLowerCase();
  const out: Record<string, string | undefined> = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    out[field] = headers.find((h) => names.includes(norm(h)));
  }
  return out;
}
