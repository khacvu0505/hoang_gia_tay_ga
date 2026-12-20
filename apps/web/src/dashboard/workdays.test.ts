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
});
