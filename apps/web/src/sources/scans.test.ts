import { expect, it } from 'vitest';
import { type Scan, scanReasons, scanResult, scanSaid, scanTime } from './scans';

const scan = (o: Partial<Scan> = {}): Scan => ({ at: '2026-12-24T07:00:00', auto: true, missed: false, tries: 1, added: 0, problems: [], readProblem: null, ...o });
const away = (n: number, why = 'Không kết nối được với Google Drive.') => ({ branch: `CN0${n}`, file: null, why, away: n });

it('one line for each scan', () => {
  const of = (o: Partial<Scan>) => Object.values(scanResult(scan(o))).join(' ');
  expect(of({})).toBe('ok Không có ảnh mới');
  expect(of({ added: 42 })).toBe('ok Thêm 42 ảnh');
  expect(of({ missed: true })).toBe('error Không chạy');
  expect(of({ problems: [away(1), away(2)], added: 5 })).toBe('error Lỗi 2 chi nhánh, các chi nhánh khác thêm 5 ảnh');
  expect(of({ added: 3, readProblem: 'x' })).toBe('error Thêm 3 ảnh, nhưng chưa đọc hết');
  expect(of({ problems: [{ branch: 'CN01', file: 'a.pdf', why: 'Không phải ảnh.' }] })).toBe('ok Không có ảnh mới'); // the scan itself worked
  expect([scanTime(scan()), scanTime(scan({ auto: false }))]).toEqual(['07:00 24/12, tự động', '07:00 24/12, bấm tay']);
});

it('the reasons under it, the same one only once', () => {
  expect(scanReasons(scan())).toEqual([]);
  expect(scanReasons(scan({ tries: 2, problems: [away(1), away(2), away(3, 'Link chưa được chia sẻ.')], readProblem: 'Hết tiền.' }))).toEqual([
    'CN01, CN02: Không kết nối được với Google Drive.',
    'CN03: Link chưa được chia sẻ.',
    'Đọc ảnh: Hết tiền.',
    'Đã tự thử lại 1 lần, vẫn lỗi.',
  ]);
  expect(scanReasons(scan({ tries: 2, problems: [{ branch: 'CN01', file: 'a.pdf', why: 'Không phải ảnh.' }] }))).toEqual(['CN01: a.pdf: Không phải ảnh.']); // the second try worked
});

it('after the button: how many were not taken, and exactly why, also when others came in', () => {
  const file = (n: number, why = 'Trùng với ảnh đã gửi ở CN21.') => ({ branch: 'CN02', file: `${n}.png`, why });
  const said = (added: number, problems: Scan['problems'], branch?: string) => Object.values(scanSaid({ added, problems }, branch)).join(' ');
  expect(said(0, [])).toBe('success Không có ảnh mới.');
  expect(said(2, [], 'CN02')).toBe('success CN02: Nhận thêm 2 ảnh mới.');
  expect(said(1, [file(1), file(2)], 'CN02')).toBe('warning CN02: Nhận thêm 1 ảnh mới. 2 ảnh bị trùng với ảnh đã gửi ở CN21, nên không nhận.');
  expect(said(0, [file(1), file(2, 'Không phải ảnh.')], 'CN02')).toBe('warning CN02: Không có ảnh mới. 1 ảnh bị trùng với ảnh đã gửi ở CN21, nên không nhận. 1 tệp không nhận: không phải ảnh.');
  expect(said(0, [away(1)])).toBe('warning CN01: Không kết nối được với Google Drive.');
  expect(said(3, [away(1), file(1)])).toBe('warning Nhận thêm 3 ảnh mới. CN01: Không kết nối được với Google Drive. CN02: 1 ảnh bị trùng với ảnh đã gửi ở CN21, nên không nhận.');
  expect(said(0, [away(1), away(2), away(3), away(4)])).toMatch(/Còn 1 lý do khác, xem Lịch sử quét\.$/);
});
