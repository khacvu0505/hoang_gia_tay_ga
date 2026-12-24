import { expect, it } from 'vitest';
import { type Detail, forDev, refused, sizeOf } from './log';

it('how big a problem is', () => {
  expect(sizeOf({ count: 12, people: 3, who: 'cn01' })).toBe('12 lần, 3 người');
  expect(sizeOf({ count: 1, people: 1, who: 'cn01' })).toBe('1 lần, cn01');
  expect(sizeOf({ count: 4, people: 0, who: null })).toBe('4 lần');
  expect([refused({ status: 401 }), refused({ status: 201 }), refused({ status: null })]).toEqual([true, false, false]);
});

it('the text for the developer has all of it', () => {
  const d: Detail = {
    code: 'HG-7K2F', kind: 'error', count: 2, first: '2026-12-24T10:00:00', last: '2026-12-24T10:42:07', text: 'staff.update(): away', route: 'PUT /catalog/staff/:id', stack: ['at a (src/a.ts:1:2)'], agent: null,
    times: [{ id: 2, at: '2026-12-24T10:42:07', who: 'cn01', page: 'catalog', path: '/catalog/staff/12', status: 500, ms: 31 }],
    changes: [{ id: 1, at: '2026-12-24T10:40:00', who: 'admin', text: 'sửa quy tắc' }],
  };
  expect(forDev(d, (k) => (k === 'catalog' ? 'Chi nhánh, nhân sự' : k))).toBe(
    [
      'HG-7K2F · Lỗi máy chủ · 2 lần, từ 10:00:00 24/12 đến 10:42:07 24/12', 'staff.update(): away', 'Ở: PUT /catalog/staff/:id (/catalog/staff/12), trang Chi nhánh, nhân sự', 'Lần cuối: cn01, mã 500, 31 ms',
      '', 'Vị trí trong code:', '  at a (src/a.ts:1:2)', '', 'Thay đổi trong 30 phút trước đó:', '  10:40:00 24/12 admin: sửa quy tắc',
    ].join('\n'),
  );
  expect(forDev({ ...d, stack: [], changes: [] }, String)).toMatch(/trước đó:\n {2}không có$/);
});
