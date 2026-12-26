// Uses a fake Prisma: these tests never touch a database.
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SummaryService } from '../summary/summary.service.js';
import { DayService, parseDay } from './day.service.js';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const DAY = '2026-11-09';
const MARK = { staffId: 1, date: d(DAY), kind: 'full', branchId: 10, gridBranchId: 10, lateAt: null, fileId: 3, choice: null, fileKind: null, fileBranchId: null, fileLateAt: null };

function make(o: { mark?: object; punch?: { n: number; at: string | null }; closed?: string; staff?: object | null } = {}) {
  const calls = { saved: [] as any[], deleted: [] as any[], rebuilt: [] as string[][] };
  const tx = {
    $executeRaw: async () => 1,
    $queryRaw: async () => [o.punch ?? { n: 0, at: null }],
    staff: { findUnique: async () => (o.staff === undefined ? { branchId: 10, startDate: d('2026-10-01'), endDate: d('2026-11-30'), moves: [{ date: d('2026-11-20'), fromBranchId: 20 }] } : o.staff) },
    branch: { findUnique: async ({ where }: any) => (where.id === 99 ? null : { id: where.id }) },
    branchClosure: { findFirst: async () => (o.closed ? { reason: o.closed } : null) },
    dayMark: { findUnique: async () => o.mark ?? null, deleteMany: async ({ where }: any) => void calls.deleted.push(where), upsert: async (x: any) => void calls.saved.push(x) },
  };
  const prisma = { $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) } as unknown as PrismaService;
  const summary = { rebuild: async (a: string, b: string) => void calls.rebuilt.push([a, b]) } as unknown as SummaryService;
  return { days: new DayService(prisma, summary), calls };
}
const full = (o: object = {}) => ({ kind: 'full' as const, branchId: 10, at: null, ...o });

beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-12-26T05:00:00Z'), toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

it('saves the day over the sheet, keeps what the sheet said, and rebuilds only that day', async () => {
  const { days, calls } = make({ mark: MARK });
  await days.save(1, DAY, full({ kind: 'half' }));
  expect(calls.saved[0].update).toEqual({ kind: 'half', branchId: 10, gridBranchId: 10, lateAt: null, choice: 'fixed', fileKind: 'full', fileBranchId: 10, fileLateAt: null }); // no fileId: it stays
  expect(calls.rebuilt).toEqual([[DAY, DAY]]);
});

it('a day without a sheet belongs to the branch the person was at that day', async () => {
  const { days, calls } = make();
  await days.save(1, DAY, full({ at: '07:20' }));
  expect(calls.saved[0].create).toMatchObject({ staffId: 1, date: d(DAY), gridBranchId: 20, branchId: 10, lateAt: '07:20', choice: 'fixed', fileKind: null });
  expect(calls.saved[0].create.fileId).toBeUndefined(); // typed by hand
});

it('the hour of the machine is not written down again: it keeps its seconds', async () => {
  const { days, calls } = make({ punch: { n: 2, at: '07:45' } });
  await days.save(1, DAY, full({ at: '07:45' }));
  await days.save(1, DAY, full({ at: '07:20' }));
  expect(calls.saved.map((x) => x.update.lateAt)).toEqual([null, '07:20']);
});

it('"Bỏ sửa": back to the sheet, or the day is removed when there was none', async () => {
  const over = make({ mark: { ...MARK, kind: 'off', choice: 'fixed', fileKind: 'full', fileBranchId: 10, fileLateAt: '07:45' } });
  await over.days.save(1, DAY, null);
  expect(over.calls.saved[0].update).toMatchObject({ kind: 'full', lateAt: '07:45', choice: null, fileKind: null });
  const typed = make({ mark: { ...MARK, fileId: null, choice: 'fixed' } });
  await typed.days.save(1, DAY, null);
  expect([typed.calls.saved, typed.calls.deleted, typed.calls.rebuilt.length]).toEqual([[], [{ staffId: 1, date: d(DAY) }], 1]);
});

it.each([
  ['a day that has not come', '2026-12-27', full(), {}, 'chưa tới'],
  ['not a day', '2026-02-31', full(), {}, 'Bad date'],
  ['before the first working day', '2026-09-30', full(), {}, 'ngoài thời gian làm việc'],
  ['after the last one', '2026-12-01', full(), {}, 'ngoài thời gian làm việc'],
  ['a branch that does not exist', DAY, full({ branchId: 99 }), {}, 'Không tìm thấy chi nhánh'],
  ['a closed day', DAY, full(), { closed: 'Sửa cửa hàng' }, 'Sửa cửa hàng'],
  ['absent, yet punched', DAY, full({ kind: 'absent' }), { punch: { n: 1, at: null } }, 'máy có lượt chấm'],
  ['somebody unknown', DAY, full(), { staff: null }, 'Không tìm thấy nhân viên'],
])('%s: refused, nothing saved', async (_name, date, input, o, message) => {
  const { days, calls } = make(o);
  await expect(days.save(1, date, input)).rejects.toThrow(message);
  expect(calls).toEqual({ saved: [], deleted: [], rebuilt: [] });
});

it('parseDay', () => {
  expect(parseDay({ kind: 'full', branchId: 1, at: '07:20' })).toEqual({ kind: 'full', branchId: 1, at: '07:20' });
  expect(parseDay({ kind: 'half', branchId: 1, at: '07:20' }).at).toBeNull();
  for (const x of [null, {}, { kind: 'x', branchId: 1 }, { kind: 'full' }, { kind: 'full', branchId: 0 }, { kind: 'full', branchId: 1, at: '7:20' }, { kind: 'full', branchId: 1, at: '24:00' }]) expect(() => parseDay(x)).toThrow();
});
