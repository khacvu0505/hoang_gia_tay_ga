import { describe, expect, it } from 'vitest';
import type { BranchDay } from './attendanceDay';
import { dayNotes } from './dayNotes';

const branch = (id: number, status: BranchDay['sourceStatus'], o: Partial<BranchDay> = {}): BranchDay => ({
  branchId: id, code: `CN0${id}`, name: `Tay Ga Hoàng Gia · ${id} Ký Con`, staffTotal: 5, present: 0, late: 0, absent: 0, early: 0, missingOut: 0, sourceStatus: status,
  closedReason: status === 'closed' ? 'Đi du lịch' : null, closedPunchStaff: 0, off: 0, offPunched: 0, ...o,
});
const said = (branches: BranchDay[], answers = 0) => dayNotes(branches, '2026-12-20', answers).map((n) => `${n.before ?? ''}${n.strong}${n.rest}`);

describe('quiet lines of the day', () => {
  it('names the branches that sent nothing, three at most', () => {
    expect(said([branch(1, 'received'), branch(2, 'missing')])).toEqual(['2 Ký Con chưa gửi chấm công ngày 20/12, chưa tính vào số người đi làm.']);
    expect(said([branch(1, 'received'), branch(2, 'missing'), branch(3, 'missing')])[0]).toMatch(/^2 Ký Con và 3 Ký Con chưa gửi/);
    expect(said([branch(1, 'received'), ...[2, 3, 4, 5, 6].map((i) => branch(i, 'missing'))])[0]).toMatch(/^2 Ký Con, 3 Ký Con, 4 Ký Con và 2 chi nhánh khác chưa gửi/);
    expect(said([branch(1, 'missing'), branch(2, 'missing')])).toEqual(['Chưa chi nhánh nào gửi chấm công ngày 20/12.']);
  });
  it('a closed branch is never "chưa gửi"; it is said only when people punched anyway', () => {
    expect(said([branch(1, 'closed'), branch(2, 'closed', { closedPunchStaff: 2 })])).toEqual(['2 Ký Con đang đặt nghỉ ngày 20/12 nhưng có 2 người chấm công.']);
  });
  it('a day off with punches, for branches that are counted', () => {
    expect(said([branch(1, 'received', { offPunched: 1 }), branch(2, 'closed', { offPunched: 1 })])).toEqual(['1 người ở 1 Ký Con ghi nghỉ trong bảng công nhưng có chấm công, đang tính là đi làm.']);
  });
  it('questions last; nothing to say = no line; a branch without staff is not missing', () => {
    expect(said([branch(1, 'received'), branch(2, 'missing', { staffTotal: 0 })], 38)).toEqual(['Còn 38 câu cần trả lời về các dòng chấm công chưa rõ.']);
    expect(said([branch(1, 'received')])).toEqual([]);
  });
});
