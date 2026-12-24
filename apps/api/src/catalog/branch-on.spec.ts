import { branchOn } from './branch-on.js';
import { loadLookup } from '../ingest/lookup.js';
import { checkRows } from '../ingest/parse.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe('branchOn', () => {
  const p = { branch: 'CN05', moves: [{ date: d('2026-12-25'), fromBranch: 'CN03' }, { date: d('2026-12-10'), fromBranch: 'CN01' }] };
  it.each([
    ['2026-12-09', 'CN01', { date: '2026-12-10', branch: 'CN03' }],
    ['2026-12-10', 'CN03', { date: '2026-12-25', branch: 'CN05' }],
    ['2026-12-24', 'CN03', { date: '2026-12-25', branch: 'CN05' }],
    ['2026-12-25', 'CN05', null],
  ])('%s', (day, now, next) => expect(branchOn(p, day)).toEqual({ now, next }));
  it('never moved', () => expect(branchOn({ branch: 'CN05', moves: [] }, '2026-12-24')).toEqual({ now: 'CN05', next: null }));
});

it('a punch without a branch code belongs to the branch of that day, also when the file comes in after the move', async () => {
  const none = { findMany: async () => [] };
  const db = { staff: { findMany: async () => [{ id: 1, code: 'NV1', branchId: 5, moves: [{ date: d('2026-12-25'), fromBranchId: 3 }] }] }, branch: { findMany: async () => [{ id: 9, code: 'CN09' }] }, codeAlias: none, typeWord: none };
  const mapping = { staff_code: 'staff_code', branch_code: 'branch_code', punch_time: 'punch_time', type: 'type' };
  const row = (punch_time: string, branch_code = '') => ({ staff_code: 'NV1', branch_code, punch_time, type: 'in' });
  const { good } = checkRows([row('2026-12-24 07:30:00'), row('2026-12-24 23:59:59'), row('2026-12-25 00:00:01'), row('2026-12-24 08:00:00', 'CN09')], mapping, await loadLookup(db as unknown as PrismaService));
  expect(good.map((g) => g.branchId)).toEqual([3, 3, 5, 9]);
});
