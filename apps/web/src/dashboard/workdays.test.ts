import { describe, expect, it } from 'vitest';
import { attendanceNote, daysOffLabel, isDayOff } from './workdays';

const SUN = [0];

describe('days off', () => {
  it('knows Sunday is off', () => {
    expect(isDayOff('2026-12-20', SUN)).toBe(true);
    expect(isDayOff('2026-12-19', SUN)).toBe(false);
    expect(isDayOff('2026-12-20', [])).toBe(false);
    expect(daysOffLabel(SUN)).toBe('Chủ nhật');
  });
});

describe('attendanceNote', () => {
  it('nothing when the newest day is today', () => {
    expect(attendanceNote('2026-12-20', '2026-12-20', SUN)).toBeNull();
  });
  it('today is a day off and nothing else is missing → grey, no upload link', () => {
    expect(attendanceNote('2026-12-19', '2026-12-20', SUN)).toEqual({
      tone: 'info',
      upload: false,
      text: 'Hôm nay 20/12 (Chủ nhật) là ngày nghỉ — đang xem 19/12, ngày làm việc gần nhất.',
    });
  });
  it('without days off, Sunday counts as a working day', () => {
    expect(attendanceNote('2026-12-19', '2026-12-20', [])?.tone).toBe('info');
    expect(attendanceNote('2026-12-19', '2026-12-21', [])?.text).toBe('Chưa có file chấm công ngày 20/12 (Chủ nhật) — 19/12 là ngày mới nhất đã tải.');
  });
  it('demo day 22/12 before the upload: Monday 21/12 is missing (Sunday skipped) → orange', () => {
    expect(attendanceNote('2026-12-19', '2026-12-22', SUN)).toEqual({
      tone: 'warning',
      upload: true,
      text: 'Chưa có file chấm công ngày 21/12 (Thứ 2) — 19/12 là ngày mới nhất đã tải.',
    });
  });
  it('demo day after uploading 21/12: only today is open → grey, files come after closing', () => {
    expect(attendanceNote('2026-12-21', '2026-12-22', SUN)).toEqual({
      tone: 'info',
      upload: true,
      text: 'Hôm nay 22/12 chưa có file chấm công (thường tải sau giờ tan ca) — 21/12 là ngày mới nhất đã tải.',
    });
  });
  it('several working days missing → count and range', () => {
    expect(attendanceNote('2026-12-19', '2026-12-24', SUN)?.text).toBe(
      'Chưa có file chấm công 3 ngày làm việc (21/12–23/12) — 19/12 là ngày mới nhất đã tải.',
    );
  });
});
