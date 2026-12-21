import { describe, expect, it } from 'vitest';
import { attendanceNote } from './workdays';

describe('attendanceNote', () => {
  it('nothing when the newest day is today', () => {
    expect(attendanceNote('2026-12-20', '2026-12-20')).toBeNull();
  });
  it('only today is open (Sunday is a normal day)', () => {
    expect(attendanceNote('2026-12-19', '2026-12-20')).toBe('Hôm nay 20/12 chưa có dữ liệu chấm công — đang xem 19/12, ngày mới nhất.');
  });
  it('one past day without data → full date', () => {
    expect(attendanceNote('2026-12-19', '2026-12-21')).toBe('20/12/2026 không có dữ liệu chấm công — đang xem 19/12, ngày mới nhất.');
  });
  it('several past days without data → range', () => {
    expect(attendanceNote('2026-12-19', '2026-12-24')).toBe('20/12–23/12 không có dữ liệu chấm công — đang xem 19/12, ngày mới nhất.');
  });

  describe('with Lịch nghỉ chi nhánh (whole-company closures)', () => {
    const tet = (d: string) => (d >= '2027-02-05' && d <= '2027-02-12' ? 'Tết' : null);
    it('every missing day closed for the same reason → says so', () => {
      expect(attendanceNote('2027-02-04', '2027-02-08', tet)).toBe('05/02–07/02: cả công ty nghỉ (Tết) — đang xem 04/02, ngày mới nhất.');
      expect(attendanceNote('2027-02-04', '2027-02-06', tet)).toBe('05/02/2027: cả công ty nghỉ (Tết) — đang xem 04/02, ngày mới nhất.');
      expect(attendanceNote('2027-02-04', '2027-02-05', tet)).toBe('Hôm nay 05/02: cả công ty nghỉ (Tết) — đang xem 04/02, ngày mới nhất.');
    });
    it('some missing days not closed → plain wording', () => {
      expect(attendanceNote('2027-02-10', '2027-02-15', tet)).toBe('11/02–14/02 không có dữ liệu chấm công — đang xem 10/02, ngày mới nhất.');
    });
  });
});
