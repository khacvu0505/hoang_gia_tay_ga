import { describe, expect, it } from 'vitest';
import type { BranchDay } from './attendanceDay';
import { groupOf } from './BranchDayTable';
import { dayStory, dayTotals } from './DayPanel';

const shop = (o: Partial<BranchDay> = {}): BranchDay => ({ branchId: 1, code: 'CN01', name: 'A · B', staffTotal: 8, present: 7, late: 2, absent: 1, early: 1, missingOut: 0, sourceStatus: 'received', closedReason: null, closedPunchStaff: 0, off: 0, offPunched: 0, ...o });
const said = (p: { text: string }[]) => p.map((x) => x.text).join('');

describe('one day of attendance', () => {
  it('branches that sent nothing or are closed are not counted', () => {
    const t = dayTotals([shop(), shop({ absent: 0, present: 8 }), shop({ sourceStatus: 'missing', present: 0, late: 0, early: 0, absent: 8 }), shop({ sourceStatus: 'closed', staffTotal: 0, present: 0, late: 0, absent: 0, early: 0 })]);
    expect(t).toEqual({ total: 16, present: 15, late: 4, absent: 1, early: 2, missingOut: 0, off: 0, notSent: 1 });
    expect(said(dayStory(t, 4.3))).toBe('1 người vắng, ít hơn mọi ngày (thường khoảng 4). 1 chi nhánh chưa gửi, chưa tính vào đây. ');
    expect(said(dayStory({ ...t, absent: 6, notSent: 0 }, 4.3))).toBe('6 người vắng, nhiều hơn mọi ngày (thường khoảng 4). ');
    expect(said(dayStory({ ...t, absent: 5, notSent: 0 }, 4.3))).toBe('5 người vắng, như mọi ngày. ');
    expect(said(dayStory({ ...t, absent: 2, notSent: 0 }, 0.3))).toBe('2 người vắng, nhiều hơn mọi ngày (thường không ai). ');
  });
  it('people on a day off are their own number, not absent and not in the total', () => {
    expect(dayTotals([shop({ off: 2 }), shop({ off: 1 }), shop({ sourceStatus: 'missing', present: 1, absent: 7, late: 1 })])).toMatchObject({ total: 17, present: 15, absent: 2, off: 3 }); // the last branch sent nothing, one person helped elsewhere
    expect(groupOf(shop({ absent: 0, late: 0, early: 0, off: 2 }))).toBe(4);
  });
  it('says it plainly when all is well', () => {
    const t = dayTotals([shop({ present: 8, absent: 0, late: 0 })]);
    expect(said(dayStory(t, null))).toBe('Không ai vắng, không ai trễ. ');
  });
  it('groups: not sent, absent, late, left early or no time out, all fine, not counted', () => {
    expect([shop({ sourceStatus: 'missing' }), shop(), shop({ absent: 0 }), shop({ absent: 0, late: 0 }), shop({ absent: 0, late: 0, early: 0, missingOut: 1 }), shop({ absent: 0, late: 0, early: 0 }), shop({ sourceStatus: 'closed' }), shop({ staffTotal: 0 })].map(groupOf)).toEqual([0, 1, 2, 3, 3, 4, 5, 5]);
  });
});
