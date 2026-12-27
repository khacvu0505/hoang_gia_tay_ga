import { describe, expect, it } from 'vitest';
import { changed, kindsOf, monthToOpen, typedOf, type Day, awayOf } from './day';

const day = (o: Partial<Day> = {}): Day => ({ date: '2026-11-09', status: 'late', mark: null, at: null, firstIn: '07:45', lastOut: '17:40', lateMin: 15, earlyMin: 0, missingOut: false, home: 'CN01', edited: false, canBeAbsent: false, ...o });

it('an older day opens its month; the newest 14 days stay as they are', () => {
  expect(['2026-11-30', '2026-11-17', '2026-11-16', '2026-11-05', '2026-10-31'].map((d) => monthToOpen(d, '2026-11-30'))).toEqual(['', '', '2026-11', '2026-11', '2026-10']);
  expect(monthToOpen('2026-11-28', '2026-12-05')).toBe(''); // the newest days go over the end of a month
});

describe('Sửa one day', () => {
  it('starts at what the day counts for now', () => {
    expect(typedOf(day())).toEqual({ kind: 'full', branch: 'CN01', at: '07:45' });
    expect(typedOf(day({ status: 'on_time', mark: 'half', at: 'CN04' }))).toMatchObject({ kind: 'half', branch: 'CN04' });
    expect(typedOf(day({ status: 'on_time', mark: 'off' })).kind).toBe('full'); // OFF in the sheet, yet punched: counts as came
    expect(typedOf(day({ status: 'off', mark: 'off', firstIn: null })).kind).toBe('off');
    expect(typedOf(day({ status: 'absent', firstIn: null })).kind).toBe('absent');
    expect(typedOf(day({ status: 'no_data', firstIn: null })).kind).toBeNull();
  });

  it('only a real change can be saved', () => {
    const d = day();
    const t = typedOf(d);
    expect(changed(d, t)).toBe(false);
    expect(changed(d, { ...t, at: '07:20' })).toBe(true);
    expect(changed(d, { ...t, branch: 'CN04' })).toBe(true);
    expect(changed(d, { ...t, kind: 'off' })).toBe(true);
    const off = day({ status: 'off', firstIn: null });
    expect(changed(off, { kind: 'off', branch: 'CN04', at: '07:20' })).toBe(false);
    expect(changed(day({ status: 'no_data' }), { kind: null, branch: 'CN04', at: null })).toBe(false);
  });

  it('Vắng only without a punch', () => {
    expect(kindsOf(day()).map((k) => k.value)).toEqual(['full', 'half', 'off']);
    expect(kindsOf(day({ canBeAbsent: true })).map((k) => k.value)).toContain('absent');
  });
});

describe('days at another branch', () => {
  const d = (date: string, o: Partial<Day>): Day => ({ date, status: 'on_time', mark: null, at: null, firstIn: '07:20', lastOut: '17:40', lateMin: 0, earlyMin: 0, missingOut: false, home: 'CN11', edited: false, canBeAbsent: false, ...o });
  it('adds up per branch, the longest first, with the dates in order', () => {
    const days = [d('2026-12-19', { at: 'CN19', mark: 'half' }), d('2026-12-18', { at: 'CN19', status: 'late' }), d('2026-12-10', {}), d('2026-12-09', { at: 'CN16' }), d('2026-12-08', { at: 'CN16' }), d('2026-12-07', { at: 'CN16' })];
    expect(awayOf(days)).toEqual([{ code: 'CN16', days: 3, dates: ['2026-12-07', '2026-12-08', '2026-12-09'] }, { code: 'CN19', days: 1.5, dates: ['2026-12-18', '2026-12-19'] }]);
  });
  it('a day off or absent is not a day there', () => {
    expect(awayOf([d('2026-12-07', { at: 'CN16', status: 'off', mark: 'off' }), d('2026-12-08', { at: 'CN16', status: 'absent' }), d('2026-12-09', { at: null })])).toEqual([]);
  });
});
