import { morningText, type MorningInput } from './morning.js';

const store = (n: number, over: object = {}) => ({ code: `CN0${n}`, name: `Cửa hàng ${n}`, staffTotal: 5, sourceStatus: 'received' as const, closedPunchStaff: 0, ...over });
const quiet: MorningInput = { date: '2026-12-20', day: { staffTotal: 10, present: 9, late: 2, absent: 1 }, branches: [store(1), store(2)], late7: [], openErrors: 0 };

describe('morningText', () => {
  it('a normal day: three people by name, the rest as a number', () => {
    const late7 = ['An', 'Bình', 'Chi', 'Dũng', 'Em'].map((name, i) => ({ name, branchCode: 'CN01', lateDays: i < 4 ? 4 : 2 }));
    expect(morningText({ ...quiet, late7, openErrors: 165 })).toBe(
      `[Hoàng Gia] Chấm công ngày 20/12

Có mặt 9/10 · Trễ 2 · Vắng 1
Đã gửi: đủ 2/2 chi nhánh

CẦN CHÚ Ý
• An (CN01): trễ 4 lần trong 7 ngày
• Bình (CN01): trễ 4 lần trong 7 ngày
• Chi (CN01): trễ 4 lần trong 7 ngày
• và 1 người khác trễ từ 3 lần
• 165 dòng chấm công cần xử lý`,
    );
  });

  it('nothing to report', () => {
    expect(morningText(quiet)).toMatch(/\n\nKhông có gì cần chú ý\.$/);
    expect(morningText(quiet)).not.toMatch(/CẦN CHÚ Ý|Nghỉ|Xem chi tiết/);
  });

  it('stores that did not send come first; a store without staff is not expected to send', () => {
    const text = morningText({ ...quiet, branches: [store(1), store(2, { sourceStatus: 'missing' }), store(3, { sourceStatus: 'missing', staffTotal: 0 })], openErrors: 1 });
    expect(text).toContain('Đã gửi: 1/2 chi nhánh');
    expect(text).toContain('CẦN CHÚ Ý\n• CN02 – Cửa hàng 2: chưa gửi chấm công\n• 1 dòng');
    expect(text).not.toContain('CN03');
  });

  it('closed stores are counted apart, and named only when people punched there', () => {
    const text = morningText({ ...quiet, branches: [store(1), store(2, { sourceStatus: 'closed' }), store(3, { sourceStatus: 'closed', closedPunchStaff: 2 })] });
    expect(text).toContain('Đã gửi: đủ 1/1 chi nhánh\nNghỉ: 2 chi nhánh');
    expect(text).toContain('• CN03 – Cửa hàng 3: đang đặt nghỉ nhưng có 2 người chấm công');
    expect(text).not.toContain('CN02');
  });

  it('the whole company closed: no attendance numbers', () => {
    const text = morningText({ ...quiet, branches: [store(1, { sourceStatus: 'closed' })] });
    expect(text).not.toContain('Có mặt');
    expect(text).toContain('Nghỉ: 1 chi nhánh');
  });

  it('stays under the Zalo limit of 2,000 characters on a very bad day', () => {
    const bad = Array.from({ length: 60 }, (_, i) => store(i, { name: 'x'.repeat(60), sourceStatus: i % 2 ? 'missing' : 'closed', closedPunchStaff: 3 }));
    const late7 = Array.from({ length: 50 }, () => ({ name: 'y'.repeat(60), branchCode: 'CN01', lateDays: 7 }));
    const text = morningText({ ...quiet, branches: bad, late7, openErrors: 9999, link: 'https://example.com' });
    expect(text.length).toBeLessThan(2000);
    expect(text).toContain('và 25 chi nhánh khác chưa gửi');
    expect(text).toMatch(/Xem chi tiết: https:\/\/example\.com$/);
  });
});
