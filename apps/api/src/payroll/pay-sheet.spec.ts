// Made-up people and amounts, in the shape of the client's table.
import { numberOf, paySheetOf } from './pay-sheet.js';

const HEAD = ['Mã NV', 'Chức vụ', 'Chi nhánh', 'Công chuẩn', 'Nghỉ phép có lương', 'Nghỉ không lương', 'Làm thêm (ngày)', 'Công nhập tay', 'Miễn x1,5', 'Lương cơ bản', 'Trách nhiệm', 'Chuyên cần', 'Phụ cấp', 'Cơm tối', 'Cơm trưa', 'Ngoại trú / Bồi dưỡng', 'Bồi dưỡng quản lý', 'Thưởng / điều chỉnh', 'BHXH', 'Tạm ứng', 'Lương chuyển khoản', 'Số lần đi trễ', 'Ngày trừ thêm x1,5', 'Ngày làm thực tế', 'Tổng thu nhập', 'Thu nhập theo công', 'Phạt đi trễ', 'THỰC NHẬN', 'Ghi chú'];
const ROW = ['NV901', 'Thợ', '394 NCT', '30', '0', '4', '0', '15', 'x', '1000000', '200000', '300000', '400000', '500000', '600000', '700000', '800000', '-50000', '0', '3000000', '0', '2', '', '15', '4500000', '#REF!', '#REF!', '#REF!', 'Vào giữa tháng'];
const sheet = (...rows: string[][]) => paySheetOf('Bảng lương', [['3.1 BẢNG LƯƠNG THÁNG 11/2026: MẪU'], [], HEAD, ...rows])!;

describe('the pay table of the client', () => {
  it('every typed column lands in its place, calculated ones are left alone', () => {
    const s = sheet(ROW, ['Tổng 394 NCT', '', '', '', '', '', '', '', '', '1000000'], []);
    expect(s).toMatchObject({ month: '2026-11', missing: [], problems: [] });
    expect(s.rows).toEqual([{ row: 4, code: 'NV901', name: null, branch: '394 NCT', line: {
      title: 'Thợ', note: 'Vào giữa tháng', noExtra: true, stdDays: 30, paidLeave: 0, off: 4, overtime: 0, work: 15, late: 2,
      base: 1_000_000, duty: 200_000, diligence: 300_000, allowance: 400_000, dinner: 500_000, lunch: 600_000, stay: 700_000, manager: 800_000, bonus: -50_000, insurance: 0, advance: 3_000_000, transfer: 0,
    } }]);
  });

  it('says what it could not read, a wrong total, a code twice and a missing column', () => {
    const bad = [...ROW]; bad[10] = 'hai trăm'; bad[7] = ''; bad[8] = '';
    const s = sheet(bad, ROW);
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0].line).toMatchObject({ duty: 0, work: null, noExtra: false });
    expect(s.problems).toEqual([
      'Dòng 4 (NV901): không dùng được "hai trăm" ở cột Trách nhiệm, tạm để trống.',
      'Dòng 4 (NV901): các khoản cộng lại là 4.300.000, file ghi tổng 4.500.000.',
      'Dòng 5 (NV901): mã này đã có ở dòng 4, dòng sau không được đọc.',
    ]);
    const less = paySheetOf('x', [['Mã NV', 'Lương cơ bản'], ['NV1', '5.000.000']])!;
    expect(less.rows[0].line).toMatchObject({ base: 5_000_000, off: null, late: null, stdDays: null });
    expect(less.missing).toContain('Tạm ứng');
    expect(less.absent).toEqual(expect.arrayContaining(['advance', 'off', 'late', 'noExtra', 'note', 'title']));
    expect(less.absent).not.toContain('base');
    expect(s.absent).toEqual([]);
  });

  it('a number that cannot be saved is named here, not when somebody presses Lưu', () => {
    const odd = [...ROW]; odd[3] = '0'; odd[5] = '45'; odd[19] = '-500000'; odd[24] = '';
    const s = sheet(odd);
    expect(s.rows[0].line).toMatchObject({ stdDays: null, off: null, advance: 0, bonus: -50_000 });
    expect(s.problems.map((p) => p.replace(/^Dòng 4 \(NV901\): không dùng được /, ''))).toEqual(['"-500000" ở cột Tạm ứng, tạm để trống.', '"0" ở cột Công chuẩn, tạm để trống.', '"45" ở cột Nghỉ không lương, tạm để trống.']);
  });

  it('nobody with pay is lost silently: a code with a space is read, no code is said', () => {
    const row = (code: string, name: string, base = '1000000') => [code, name, base];
    const s = paySheetOf('x', [['Mã NV', 'Họ tên', 'Lương cơ bản'], row('NV 047', 'A'), row('nv047', 'A'), row('', 'Người Không Mã'), row('Chưa có mã', ''), row('Tổng 394 NCT', ''), row('', 'TỔNG CỘNG'), row('', 'Người lập bảng', '')])!;
    expect(s.rows.map((r) => r.code)).toEqual(['NV047']);
    expect(s.problems).toEqual(['Dòng 3 (nv047): mã này đã có ở dòng 2, dòng sau không được đọc.', 'Dòng 4 (Người Không Mã): không có mã nhân viên nên không được đọc.', 'Dòng 5 (Chưa có mã): không có mã nhân viên nên không được đọc.']);
  });

  it('other sheets are not pay tables', () => {
    expect(paySheetOf('Công', [['Mã NV', 'Chi nhánh', '1', '2', '3']])).toBeNull();
    expect(paySheetOf('Trống', [])).toBeNull();
  });

  it('numbers as people type them', () => {
    expect(['5.310.000', '5,310,000', '5310000', '0,5', '0.5', '-50.000', '', '-', '1.000 đ', 'abc', '1.2.3'].map(numberOf)).toEqual([5_310_000, 5_310_000, 5_310_000, 0.5, 0.5, -50_000, null, null, 1000, undefined, undefined]);
  });
});
