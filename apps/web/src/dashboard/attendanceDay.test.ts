import { describe, expect, it } from 'vitest';
import { buildAttention, todayAndPrev, type BranchDay, type TopLate } from './attendanceDay';
import type { DayRow } from './kpis';

const branch = (id: number, status: BranchDay['sourceStatus'], staffTotal = 5, closedPunchStaff = 0): BranchDay => ({
  branchId: id, code: `CN0${id}`, name: `Chi nhánh ${id}`, staffTotal, present: 0, late: 0, absent: 0, early: 0, missingOut: 0, sourceStatus: status,
  closedReason: status === 'closed' ? 'Đi du lịch' : null, closedPunchStaff,
});
const late: TopLate = { staffId: 7, code: 'NV019', name: 'Võ Hữu Châu', branchCode: 'CN03', branchName: 'Tay Ga Hoàng Gia · 135 Nguyễn Chí Thanh', lateDays: 5, lateMin: 81 };

describe('buildAttention', () => {
  it('missing branches first, then people often late, then open error rows', () => {
    const items = buildAttention({ branches: [branch(1, 'received'), branch(2, 'missing')], late7: [late], openErrors: 36 });
    expect(items.map((a) => a.tag)).toEqual(['Chưa gửi', 'Trễ 5 lần', 'Cần xử lý']);
    expect(items[0].text).toBe('CN02 – Chi nhánh 2: chưa có dữ liệu chấm công');
    expect(items[1].staff).toEqual({ id: 7, label: 'NV019 Võ Hữu Châu' });
    expect(items[1].text).toBe(' (CN03 · Tay Ga Hoàng Gia · 135 Nguyễn Chí Thanh): 5 lần trong 7 ngày, tổng 81 phút');
    expect(items[2]).toMatchObject({ text: '36 dòng chấm công hệ thống chưa hiểu', toErrors: true });
  });

  it('a closed branch is never "chưa gửi"; it is listed only when people punched anyway', () => {
    const items = buildAttention({ branches: [branch(1, 'closed', 0), branch(2, 'closed', 0, 2)], late7: [], openErrors: 0 });
    expect(items).toEqual([
      { key: 'c2', tag: 'Ngày nghỉ', text: 'CN02 – Chi nhánh 2: đang đặt nghỉ (Đi du lịch) nhưng có 2 người chấm công' },
    ]);
  });

  it('nothing to say → empty; a branch with no staff is not "missing"', () => {
    expect(buildAttention({ branches: [branch(1, 'received'), branch(2, 'missing', 0)], late7: [], openErrors: 0 })).toEqual([]);
  });
});

describe('todayAndPrev', () => {
  const row = (date: string) => ({ date }) as DayRow;
  it('previous working day skips days with no row (days off)', () => {
    const days = [row('2026-12-18'), row('2026-12-19'), row('2026-12-21')]; // 20/12 is a Sunday
    expect(todayAndPrev(days, '2026-12-21')).toEqual({ today: row('2026-12-21'), prev: row('2026-12-19') });
    expect(todayAndPrev(days, '2026-12-18').prev).toBeNull();
    expect(todayAndPrev(days, '2026-12-25')).toEqual({ today: null, prev: null });
  });
});
