// Made-up people and amounts. No database: the client is faked.
import type { MonthPerson } from '../dashboard/month.js';
import { buildRows, DEFAULT_RULE, type Person, whyNot } from './book.js';
import { type Line, parseLine, parseLines, parseMonth, parseRule } from './input.js';
import { PayrollService } from './payroll.service.js';

const line = (o: Partial<Line> = {}): Line => ({
  title: 'Thợ', note: '', base: 9_000_000, duty: 0, diligence: 0, allowance: 0, dinner: 0, lunch: 0, stay: 0, manager: 0,
  stdDays: null, noExtra: false, paidLeave: 0, overtime: 0, bonus: 0, insurance: 0, advance: 0, transfer: 0, off: null, late: null, work: null, ...o,
});
const person = (id: number, o: Partial<Person> = {}): Person => ({ id, code: `NV${id}`, name: `Người ${id}`, branchId: 1, branch: 'CN01', startDate: null, endDate: null, ...o });
const month = (staffId: number, o: Partial<MonthPerson> = {}): MonthPerson => ({ staffId, code: `NV${staffId}`, name: '', branches: 'CN01', work: 30, away: 0, awayAt: [], half: 0, off: 0, late: 0, absent: 0, noData: 0, ...o });
const rows = (o: Partial<Parameters<typeof buildRows>[0]>) => buildRows({ month: '2026-11', people: [person(1)], attendance: [month(1)], saved: new Map([[1, line()]]), before: new Map(), rule: DEFAULT_RULE, ...o });

describe('the pay table of a month', () => {
  it('days off, absent and half days are unpaid; days without data are not', () => {
    const [r] = rows({ attendance: [month(1, { off: 1, absent: 1, half: 1, noData: 4 })] });
    expect(r.attendance).toMatchObject({ off: 2.5, noData: 4, partMonth: false });
    expect(r.pay).toMatchObject({ days: 27.5, net: 8_250_000 });
  });

  it('someone who never uses the machine is not "30 days off"', () => {
    const [r] = rows({ attendance: [month(1, { work: 0, absent: 30 })] });
    expect(r).toMatchObject({ attendance: null, pay: { net: null, missing: 'attendance' } });
    expect(rows({ attendance: [], saved: new Map([[1, line({ off: 0 })]]) })[0].pay).toMatchObject({ net: 9_000_000 });
  });

  it('began or left inside the month: the days worked count; the 1st and the last day are a whole month', () => {
    const at = (o: Partial<Person>) => rows({ people: [person(1, o)], attendance: [month(1, { work: 10 })] })[0].pay!.days;
    expect(at({ startDate: '2026-11-16' })).toBe(10);
    expect(at({ endDate: '2026-11-12' })).toBe(10);
    expect(at({ startDate: '2026-11-01', endDate: '2026-11-30' })).toBe(30);
  });

  it('a new month starts with the pay of the month before, without its advances', () => {
    const before = new Map([[1, { month: '2026-10', line: line({ stdDays: 26, noExtra: true, advance: 2_000_000, bonus: 5, off: 9, late: 3, work: 4, note: 'x', paidLeave: 1, overtime: 1, insurance: 7, transfer: 8 }) }]]);
    const [r] = rows({ saved: new Map(), before });
    expect(r).toMatchObject({ copiedFrom: '2026-10', line: line({ stdDays: 26 }) }); // "Miễn" is chosen again each month
    expect(rows({ before })[0]).toMatchObject({ copiedFrom: null, line: line() }); // its own row wins
    expect(rows({ saved: new Map() })[0]).toMatchObject({ line: null, pay: null });
  });

  it('a whole month without attendance goes on, but not for who is in the attendance now or began inside the month', () => {
    const before = (full: boolean) => new Map([[1, { month: '2026-10', line: line({ off: 0 }), full }]]);
    const off = (o: Parameters<typeof rows>[0]) => rows({ saved: new Map(), attendance: [], ...o })[0].line!.off;
    expect(off({ before: before(true) })).toBe(0);
    expect(off({ before: before(false) })).toBeNull();
    expect(off({ before: before(true), attendance: [month(1, { off: 2 })] })).toBeNull();
    expect(off({ before: before(true), people: [person(1, { startDate: '2026-11-16' })] })).toBeNull();
    expect(rows({ people: [person(1, { endDate: '2026-11-12' })] })[0].partMonth).toBe(true);
  });

  it('says why a month cannot be closed', () => {
    expect(whyNot(rows({}), false)).toMatch(/chưa hết/);
    expect(whyNot(rows({ saved: new Map() }), true)).toMatch(/chưa có ai/);
    expect(whyNot(rows({ attendance: [] }), true)).toBe('Chưa có chấm công của NV1 Người 1. Hãy gõ số ngày nghỉ hoặc số ngày đi làm của họ.');
    expect(whyNot(rows({ attendance: [month(1, { late: 2 })] }), true)).toMatch(/mức phạt/);
    expect(whyNot(rows({ attendance: [month(1, { late: 2 })], rule: { ...DEFAULT_RULE, lateFine: 0 } }), true)).toBeNull();
  });
});

describe('what is sent', () => {
  it('takes a whole line, and refuses what is no amount', () => {
    expect(parseLine({ ...line(), title: ' Thợ ', extra: 1 })).toEqual(line());
    expect(parseLines({ lines: [{ staffId: 1, ...line({ bonus: -5, off: 1.5 }) }] })).toEqual([{ staffId: 1, ...line({ bonus: -5, off: 1.5 }) }]);
    for (const bad of [{ base: -1 }, { base: 1.5 }, { base: '9000000' }, { base: undefined }, { advance: NaN }, { off: 32 }, { stdDays: 0 }, { late: 0.5 }]) expect(() => parseLine({ ...line(), ...bad })).toThrow();
    for (const bad of [{}, { lines: [] }, { lines: [line()] }, { lines: [{ staffId: 1, ...line() }, { staffId: 1, ...line() }] }]) expect(() => parseLines(bad)).toThrow();
  });
  it('month and rule', () => {
    expect(parseMonth('2026-11')).toBe('2026-11');
    for (const bad of ['2026-13', '2026-1', '1999-01', undefined]) expect(() => parseMonth(bad)).toThrow();
    expect(parseRule({ stdDays: 30, freeOff: 3, factor: 1.5, lateFine: null })).toEqual(DEFAULT_RULE);
    for (const bad of [{ stdDays: 0 }, { factor: 0.5 }, { lateFine: -1 }, { lateFine: '50000' }]) expect(() => parseRule({ ...DEFAULT_RULE, ...bad })).toThrow();
  });
});

describe('a closed month', () => {
  const fake = (closed: boolean) => {
    const calls: string[] = [];
    const note = (name: string, result: unknown = {}) => async () => (calls.push(name), result);
    const db = {
      $executeRaw: async () => 0, $transaction: async (run: (tx: unknown) => unknown) => run(db),
      staff: { findMany: async () => [{ id: 1, code: 'NV1', name: 'Người 1', startDate: null, endDate: null, branch: { id: 1, code: 'CN01' }, moves: [] }] },
      payLine: { findMany: async (q: { where: { month: unknown } }) => (q.where.month instanceof Date ? [{ staffId: 1, month: new Date('2026-10-01'), ...line() }] : []), deleteMany: note('delete'), createMany: note('create') },
      payRule: { findFirst: async () => null, upsert: note('rule') },
      payMonth: { findUnique: async () => (closed ? { month: new Date('2026-10-01'), closedAt: new Date('2026-11-02T03:00:00Z'), closedBy: 'Chủ', data: { month: '2026-10', rows: ['as it was'] } } : null), create: vi.fn(note('close')), deleteMany: async () => ({ count: closed ? 1 : 0 }) },
    };
    const dashboard = { month: async () => ({ people: [month(1, { off: 1 })], emptyDays: [], helpers: [], month: '2026-10' }) };
    return { service: new PayrollService(db as never, dashboard as never), calls, db };
  };

  it('shows the numbers it was closed with and refuses every change', async () => {
    const { service, calls } = fake(true);
    expect(await service.book('2026-10')).toEqual({ month: '2026-10', rows: ['as it was'], closed: { at: '2026-11-02T03:00:00.000Z', by: 'Chủ' } });
    await expect(service.saveLines('2026-10', [{ staffId: 1, ...line() }])).rejects.toMatchObject({ status: 409 });
    await expect(service.saveRule('2026-10', DEFAULT_RULE)).rejects.toMatchObject({ status: 409 });
    await expect(service.close('2026-10', 'Chủ')).rejects.toMatchObject({ status: 409 });
    expect(calls).toEqual([]);
    expect(await service.reopen('2026-10')).toEqual({ month: '2026-10' });
  });

  it('an open month is calculated, saved and closed', async () => {
    const { service, calls, db } = fake(false);
    expect((await service.book('2026-10')).rows[0].pay).toMatchObject({ days: 29, net: 8_700_000 });
    expect(await service.saveLines('2026-10', [{ staffId: 1, ...line() }])).toEqual({ month: '2026-10', people: 1, name: 'NV1 Người 1' });
    await expect(service.saveLines('2026-10', [{ staffId: 1, ...line() }, { staffId: 2, ...line() }])).rejects.toMatchObject({ status: 400 });
    await service.close('2026-10', 'Kế toán');
    expect(calls).toEqual(['delete', 'create', 'close']);
    expect(db.payMonth.create.mock.calls[0]).toMatchObject([{ data: { closedBy: 'Kế toán', data: { rows: [{ staffId: 1, pay: { net: 8_700_000 } }] } } }]);
    await expect(service.reopen('2026-10')).rejects.toMatchObject({ status: 409 });
  });
});
