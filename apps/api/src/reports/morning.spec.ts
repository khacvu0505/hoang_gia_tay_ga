import { MAX_TEXT, morningText, type MorningInput } from './morning.js';

const person = (name: string, branch = 'Nồi Tay Ga · 222 Bình Long') => ({ name, branch });
const late = (name: string, lateMin: number) => ({ ...person(name), firstIn: '07:58', lateMin });
const shop = (name: string, now: number, before: number, over: object = {}) => ({ name: `Nồi Tay Ga · ${name}`, days: 23, matched: 23, total: now, now, before, ...over });
const month = { from: '2026-12-01', to: '2026-12-23', beforeFrom: '2026-11-01', beforeTo: '2026-11-23', noBook: [], waits: [] };
const quiet: MorningInput = { today: '2026-12-24', morning: true, attendance: { staffTotal: 10, present: 10, off: 0, late: [], absent: [], notSent: [] }, sales: null };
const att = quiet.attendance!;

describe('morningText', () => {
  it('names everyone with their branch, then the month against the same days of the month before', () => {
    const text = morningText({
      ...quiet,
      attendance: { ...att, present: 9, late: [late('Yến', 29), late('Mai', 5)], absent: [person('Long', 'Nồi Tay Ga · 26 Xô Viết Nghệ Tĩnh')] },
      sales: { ...month, branches: [shop('A', 90e6, 100e6), shop('B', 130e6, 100e6), shop('C', 70e6, 100e6)] },
      link: 'https://example.com',
    });
    expect(text).toBe(`[Hoàng Gia] Sáng 24/12
Có mặt 9/10 · Trễ 2 · Vắng 1

ĐI TRỄ (2)
• Yến (CN 222 Bình Long): vào 07:58, trễ 29 phút
• Mai (CN 222 Bình Long): vào 07:58, trễ 5 phút

VẮNG, CHƯA CHẤM CÔNG (1)
• Long (CN 26 Xô Viết Nghệ Tĩnh)

KINH DOANH 01–23/12
Thu 290 tr
Giảm 3,3% so với 01–23/11 (300 tr)
Giảm nhiều nhất:
• C: giảm 30,0%
• A: giảm 10,0%

Xem chi tiết: https://example.com`);
  });

  it('nobody late or absent: only the numbers', () => {
    expect(morningText({ ...quiet, morning: false })).toBe('[Hoàng Gia] Ngày 24/12\nCó mặt 10/10 · Trễ 0 · Vắng 0');
  });

  it('nothing from today: says so', () => {
    expect(morningText({ ...quiet, attendance: null })).toBe('[Hoàng Gia] Sáng 24/12\nChưa có chấm công hôm nay.');
  });

  it('people on a day off are one number, and nothing is said when there are none', () => {
    expect(morningText({ ...quiet, attendance: { ...att, off: 2 } })).toMatch(/Có mặt 10\/10 · Trễ 0 · Vắng 0 · Nghỉ 2$/);
    expect(morningText(quiet)).not.toContain('Nghỉ');
  });

  it('shops that did not send: five by address, the rest as a number', () => {
    const text = morningText({ ...quiet, attendance: { ...att, notSent: [1, 2, 3, 4, 5, 6, 7].map((n) => `Nồi Tay Ga · Số ${n}`) } });
    expect(text).toMatch(/CHI NHÁNH CHƯA GỬI CHẤM CÔNG \(7\)\n• Số 1\n[^]*• Số 5\n• và 2 chi nhánh khác$/);
  });

  it('nothing in the month before: only the revenue of this month', () => {
    const text = morningText({ ...quiet, sales: { ...month, branches: [shop('A', 0, 0, { matched: 0, total: 50e6 })] } });
    expect(text).toMatch(/\n\nKINH DOANH 01–23\/12\nThu 50 tr$/);
  });

  it('too few days in the month before: the same, and the shops without a sổ thu are still named', () => {
    const text = morningText({ ...quiet, sales: { ...month, noBook: ['Nồi Tay Ga · Số 1', 'Nồi Tay Ga · Số 2'], waits: [], branches: [shop('A', 10e6, 9e6, { matched: 11, total: 50e6 })] } });
    expect(text).toMatch(/Thu 50 tr\n2 chi nhánh chưa có sổ thu ngày 23\/12: Số 1, Số 2$/);
  });

  it('shops without a sổ thu and shops that only wait are named, word for word as on Kinh doanh (view.test.ts)', () => {
    const text = morningText({ ...quiet, sales: { ...month, noBook: [1, 2, 3, 4, 5, 6, 7].map((n) => `Nồi Tay Ga · Số ${n}`), waits: ['Nồi Tay Ga · Số 8'], branches: [] } });
    expect(text.split('\n').slice(-2)).toEqual(['7 chi nhánh chưa có sổ thu ngày 23/12: Số 1, Số 2, Số 3, Số 4, Số 5 và 2 chi nhánh khác', '1 chi nhánh chờ duyệt sổ thu ngày 23/12: Số 8']);
  });
  it('some days without a partner: says on how many it compares; equal is not a drop', () => {
    const text = morningText({ ...quiet, sales: { ...month, branches: [shop('A', 40e6, 40e6, { matched: 20, total: 50e6 })] } });
    expect(text).toMatch(/Thu 50 tr\nKhông đổi so với 01–23\/11 \(40 tr\)\nChỉ so được 86% số ngày, các ngày còn lại tháng trước chưa có sổ thu$/);
  });

  it('on the 2nd the month is one day', () => {
    const text = morningText({ ...quiet, sales: { from: '2026-12-01', to: '2026-12-01', beforeFrom: '2026-11-01', beforeTo: '2026-11-01', noBook: [], waits: [], branches: [shop('A', 5e6, 4e6, { days: 1, matched: 1 })] } });
    expect(text).toContain('KINH DOANH 01/12\nThu 5 tr\nTăng 25,0% so với 01/11 (4 tr)');
  });

  it('a very bad day still fits, with the sales and the link', () => {
    const many = Array.from({ length: 75 }, (_, i) => `Nguyễn Hoàng Quốc Trung ${i}`);
    const text = morningText({
      ...quiet,
      attendance: { ...att, late: many.map((n) => late(n, 30)), absent: many.map((n) => person(n)), notSent: many },
      sales: { ...month, branches: [shop('A', 1e6, 9e6)] },
      link: 'https://example.com',
    });
    expect(text.length).toBeLessThanOrEqual(MAX_TEXT);
    expect(text.length).toBeGreaterThan(MAX_TEXT - 200);
    expect(text).toMatch(/ĐI TRỄ \(75\)[^]*• và \d+ người khác\n\nVẮNG, CHƯA CHẤM CÔNG \(75\)[^]*• và \d+ người khác[^]*KINH DOANH[^]*https:\/\/example\.com$/);
  });
});
