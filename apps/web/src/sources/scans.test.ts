import { expect, it } from 'vitest';
import { type Scan, scanReasons, scanResult, scanTime } from './scans';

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
