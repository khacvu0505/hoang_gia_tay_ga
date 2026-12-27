// The whole way of a question with a made-up AI and made-up services: nothing is sent and no DB is needed.
import type { DashboardService } from '../dashboard/dashboard.service.js';
import type { ErrorsService } from '../errors/errors.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SalesService } from '../sales/sales.service.js';
import { Ai } from './ai.js';
import { NOT_SURE } from './answer.js';
import { AssistantService, parseAsk } from './assistant.service.js';
import type { Chart } from './chart.js';
import { type Args, Facts } from './facts.js';

const BRANCHES = [
  { id: 1, code: 'CN01', name: 'Nồi Tay Ga · 1 Đường A', staffCount: 2 },
  { id: 2, code: 'CN02', name: 'Nồi Tay Ga · 2 Đường B', staffCount: 2 },
  { id: 3, code: 'CN03', name: 'Nồi Tay Ga · 3 Đường C', staffCount: 2 },
];
const DATE = '2026-12-22';
const row = (code: string, revenue: number, visits = 5, waiting = 0) => ({ date: DATE, code, revenue, visits, waiting, drafts: waiting ? 1 : 0, sample: false });
/** `now` and `before` of the last day; the 7 days are given apart. */
const week = (code: string, day: [number, number], w: { total: number; days: number; now: number; before: number; matched: number }) => ({ code, ...w, bars: [[0, 0], day] });
const compared = [
  {
    key: 'days7', from: '2026-12-16', to: DATE, beforeFrom: '2026-12-09', beforeTo: '2026-12-15', bars: [],
    branches: [
      week('CN01', [10e6, 20e6], { total: 70e6, days: 7, now: 70e6, before: 100e6, matched: 7 }),
      week('CN02', [30e6, 20e6], { total: 90e6, days: 7, now: 80e6, before: 60e6, matched: 6 }),
      week('CN03', [0, 0], { total: 50e6, days: 7, now: 5e6, before: 4e6, matched: 1 }),
    ],
  },
];
const sales = {
  days: async () => ({ lastDate: DATE, days: [row('CN01', 10e6), row('CN02', 30e6)], earlier: [], waiting: { lines: 3, money: 1.5e6 } }),
  day: async () => [row('CN01', 10e6), row('CN02', 30e6), row('CN03', 0, 0, 5e6)], // CN03: every line still waits
  compare: async () => compared,
} as unknown as SalesService;
const person = (code: string, lateMin = 0) => ({ staffId: 9, code, name: 'Nguyễn Văn Bí Mật', branchCode: 'CN01', status: 'late', firstIn: '08:10', lastOut: null, lateMin, earlyMin: 0, missingOut: false });
const dashboard = {
  branches: async () => BRANCHES,
  meta: async () => ({ firstDate: '2026-12-01', lastDate: '2026-12-20' }),
  days: async (_: string, to: string) => (to === '2026-12-20' ? [{ date: '2026-12-19', late: 2, absent: 1 }, { date: to, staffTotal: 6, present: 5, late: 1, absent: 1, early: 0, missingOut: 0 }] : []),
  branchDay: async () => [{ branchId: 1, code: 'CN01', name: BRANCHES[0].name, staffTotal: 2, present: 1, late: 1, absent: 1, sourceStatus: 'received' }, { branchId: 3, code: 'CN03', name: BRANCHES[2].name, staffTotal: 2, present: 0, late: 0, absent: 0, sourceStatus: 'missing' }],
  people: async (_: string, __: number, status: string) => (status === 'late' ? [person('NV001', 12)] : [person('NV002')]),
  topLate: async () => [{ ...person('NV001'), lateDays: 4, lateMin: 60 }, { ...person('NV003'), lateDays: 4, lateMin: 50 }, { ...person('NV002'), lateDays: 1, lateMin: 5 }],
} as unknown as DashboardService;
const facts = new Facts(sales, dashboard, { answers: async () => 7 } as unknown as ErrorsService);

describe('facts', () => {
  it('a day: against the same weekday, biggest drop first, a branch whose lines all wait is named apart, not as without sổ thu', async () => {
    const f = await facts.get('sales', { period: 'day', date: null, branch: null });
    expect(f).toMatchObject({ period: 'thứ Ba 22/12/2026', revenue: '40 tr', visits: 10, comparison: { against: 'thứ Ba 15/12/2026', before: '40 tr', change: 'không đổi' }, branches_with_data: 2, branches_up: 1, branches_down: 1, no_ledger_on_last_day: { count: 0 }, ledger_waits_for_approval_on_last_day: { count: 1, branches: ['CN03'] } });
    expect(f.branches_from_biggest_drop_to_biggest_rise).toEqual([
      { code: 'CN01', name: BRANCHES[0].name, revenue: '10 tr', revenue_rank: 2, change: 'giảm 50,0%' },
      { code: 'CN02', name: BRANCHES[1].name, revenue: '30 tr', revenue_rank: 1, change: 'tăng 50,0%' },
    ]);
  });
  it('7 days: only matching days are compared, and it says so; too few of them = no percentage', async () => {
    expect(await facts.get('sales', { period: 'days7' })).toMatchObject({ revenue: '210 tr', comparison: { before: '164 tr', change: 'giảm 5,5%', compared_part_of_revenue: '155 tr', compared_days: '66% số ngày, các ngày còn lại kỳ trước chưa có sổ thu' } });
    expect(await facts.get('sales', { period: 'days7', branch: 'cn03' })).toMatchObject({ branch: 'CN03', revenue_rank: '3/3', revenue: '50 tr', comparison: 'Chưa đủ số liệu kỳ trước để so sánh.' });
  });
  it('what is not there is said in words', async () => {
    for (const [name, args] of [['sales', { period: 'day', date: '2026-12-23' }], ['sales', { period: 'day', branch: 'CN99' }], ['sales', { period: 'tuần' }], ['sales', { period: 'day', date: '2026-02-30' }], ['attendance', { date: '2026-12-22' }], ['often_late', { from: '2026-12-21' }], ['often_late', { from: '2025-01-01' }], ['luong', {}]] as const)
      expect(await facts.get(name, args), JSON.stringify(args)).toEqual({ problem: expect.any(String) });
  });
  it('people are codes, their names are never given', async () => {
    const all = JSON.stringify(await Promise.all([facts.get('attendance', {}), facts.get('often_late', {}), facts.get('missing_data', {})]));
    expect(all).toContain('#NV001');
    expect(all).not.toContain('Bí Mật');
  });
  it('attendance, ties of the often late, what is missing', async () => {
    expect(await facts.get('attendance', {})).toMatchObject({ present_of_staff: '5/6', average_per_day: { days: 2, late: '1,5', absent: '1,0' }, not_sent: { count: 1, branches: ['CN03'] } });
    expect(await facts.get('often_late', {})).toMatchObject({ people_late_3_times_or_more: 2, most_often: { times: 4, everyone: ['#NV001', '#NV003'] } });
    expect(await facts.get('missing_data', {})).toMatchObject({ ledger: { branches_without_ledger: 1 }, ledger_lines_waiting_for_approval: { lines: 3, money: '1,5 tr' }, attendance: { branches_not_sent: 1 }, attendance_questions_waiting_for_an_answer: 7 });
  });
});

describe('charts', () => {
  const draw = async (name: string, args: object) => {
    const seen: Chart[] = [];
    const fact = await facts.get(name, args as Args, (c) => seen.push(c));
    return { seen, fact };
  };
  it('branches: only those that moved that way, biggest first; earning most and least', async () => {
    const more = { ...compared[0], branches: [...compared[0].branches.slice(0, 2), week('CN03', [5e6, 20e6], { total: 50e6, days: 7, now: 50e6, before: 80e6, matched: 7 })] };
    vi.spyOn(sales, 'compare').mockResolvedValueOnce([more] as never);
    expect((await draw('sales', { period: 'days7', chart: 'biggest_drop' })).seen).toEqual([
      {
        kind: 'list', of: 'branch', tone: 'down', title: 'Giảm nhiều nhất', about: '7 ngày (16/12/2026–22/12/2026), so với 09/12/2026–15/12/2026',
        rows: [{ code: 'CN03', label: '3 Đường C', value: 0.375, text: '37,5%' }, { code: 'CN01', label: '1 Đường A', value: expect.closeTo(0.3), text: '30,0%' }],
      },
    ]);
    const codes = async (chart: string) => (await draw('sales', { period: 'days7', chart })).seen.map((c) => c.kind === 'list' && c.rows.map((r) => `${r.code} ${r.text}`));
    expect(await codes('highest_revenue')).toEqual([['CN02 90 tr', 'CN01 70 tr', 'CN03 50 tr']]);
    expect(await codes('lowest_revenue')).toEqual([['CN03 50 tr', 'CN01 70 tr', 'CN02 90 tr']]);
  });
  it('over time: the columns of the branches asked about, not without a period to compare with', async () => {
    const bars = [0, 1].map((i) => ({ from: `2026-12-2${i + 1}`, to: `2026-12-2${i + 1}`, beforeFrom: `2026-12-1${i + 4}`, beforeTo: `2026-12-1${i + 4}` }));
    vi.spyOn(sales, 'compare').mockResolvedValue([{ ...compared[0], bars }] as never);
    expect((await draw('sales', { period: 'days7', chart: 'over_time' })).seen).toMatchObject([{ kind: 'periods', period: 'days7', bars: [{ now: 0, before: 0 }, { now: 40e6, before: 40e6 }] }]);
    expect((await draw('sales', { period: 'days7', chart: 'over_time', branch: 'CN01' })).seen).toMatchObject([{ title: 'Doanh thu CN01, 1 Đường A', bars: [{}, { now: 10e6, before: 20e6 }] }]);
    expect((await draw('sales', { period: 'days7', chart: 'over_time', branch: 'CN03' })).seen).toEqual([]);
    vi.restoreAllMocks();
  });
  it('people: at most 8, and it says of how many; the AI is not told about the chart', async () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ ...person(`NV${i}`), lateDays: 9 - i, lateMin: 10 }));
    vi.spyOn(dashboard, 'topLate').mockResolvedValueOnce(many as never);
    const { seen, fact } = await draw('often_late', { chart: 'people' });
    expect(seen).toMatchObject([{ of: 'staff', about: '14/12/2026–20/12/2026. 8 trong 9 người có đi trễ', rows: Array.from({ length: 8 }, (_, i) => ({ code: `NV${i}`, label: 'CN01', text: `${9 - i} lần` })) }]);
    expect(JSON.stringify(fact)).not.toContain('8 trong 9');
  });
  it('nothing to compare, "none", or a word it does not know: no chart', async () => {
    for (const [name, args] of [['sales', { period: 'day', chart: 'biggest_drop' }], ['sales', { period: 'day', chart: 'none' }], ['sales', { period: 'day' }], ['sales', { period: 'days7', chart: 'pie' }], ['sales', { period: 'days7', chart: 'highest_revenue', branch: 'CN01' }], ['attendance', { chart: 'late_people' }], ['attendance', { chart: 'last_14_days' }]] as const)
      expect((await draw(name, args)).seen, JSON.stringify(args)).toEqual([]);
  });
});

// ---------- the conversation ----------
const says = (text: string) => ({ status: 'completed', usage: { input_tokens: 1000, output_tokens: 100 }, output: [{ type: 'message', content: [{ type: 'output_text', text }] }] });
const asks = (name: string, args: object = {}) => ({ status: 'completed', usage: { input_tokens: 1000, output_tokens: 100 }, output: [{ type: 'reasoning' }, { type: 'function_call', name, call_id: 'c1', arguments: JSON.stringify(args) }] });

function build(turns: object[], spent: { model: string; _sum: { tokensIn: number; tokensOut: number } }[] | Error = []) {
  const ai = new Ai();
  const sent: { input: unknown[]; last: boolean }[] = [];
  ai.send = vi.fn(async (_: string, input: unknown[], last: boolean) => {
    sent.push({ input: [...input], last });
    const t = turns.shift();
    if (!t || t instanceof Error) throw t ?? new Error('too many calls');
    return t;
  });
  const create = vi.fn(() => Promise.resolve({}));
  const prisma = {
    assistantUse: { create, groupBy: async () => { if (spent instanceof Error) throw spent; return spent; } },
    staff: { findMany: async ({ where }: { where: { code: { in: string[] } } }) => where.code.in.filter((c) => c === 'NV001').map((code) => ({ id: 9, code, name: 'Nguyễn Văn Bí Mật' })) },
  } as unknown as PrismaService;
  return { service: new AssistantService(prisma, ai, facts), sent, create };
}
const ask = (q: string) => parseAsk({ question: q });

describe('a question', () => {
  beforeEach(() => {
    vi.stubEnv('OPENAI_API_KEY', 'test');
    vi.stubEnv('ASSISTANT_LIMIT_USD', '');
  });
  afterEach(() => void vi.unstubAllEnvs());

  it('function, answer, name of the person, page; what was used is written down', async () => {
    const { service, sent, create } = build([asks('attendance'), says('Ngày 20/12, #NV001 trễ 12 phút.')]);
    expect(await service.ask(5, ask('Ai đi trễ?'))).toEqual({ text: 'Ngày 20/12, #NV001 trễ 12 phút.', pages: ['attendance'], people: { NV001: { id: 9, name: 'Nguyễn Văn Bí Mật' } } });
    expect(sent[1].input.map((i) => (i as { type?: string }).type)).toEqual([undefined, 'reasoning', 'function_call', 'function_call_output']);
    expect(JSON.stringify(sent)).not.toContain('Bí Mật');
    expect(create.mock.calls).toEqual([[{ data: { userId: 5, model: 'gpt-6.2-sol', tokensIn: 2000, tokensOut: 200 } }]]);
  });
  it('a chart comes with the names of its people, never without a sure answer', async () => {
    const good = await build([asks('often_late', { chart: 'people' }), says('Trễ nhiều nhất là 4 lần.')]).service.ask(5, ask('Ai hay trễ?'));
    expect(good).toMatchObject({ chart: { kind: 'list', rows: [{ code: 'NV001' }, { code: 'NV003' }, { code: 'NV002' }] }, people: { NV001: { id: 9 } } });
    const bad = await build([asks('often_late', { chart: 'people' }), says('45 lần.'), says('46 lần.')]).service.ask(5, ask('Ai hay trễ?'));
    expect(bad.chart).toBeUndefined();
  });
  it('a made-up number is sent back once; made up again = no answer', async () => {
    const once = build([asks('sales', { period: 'day' }), says('Thu 45 tr.'), says('Thu 40 tr.')]);
    expect((await once.service.ask(5, ask('Thu bao nhiêu?'))).text).toBe('Thu 40 tr.');
    expect(JSON.stringify(once.sent[2].input.at(-1))).toContain('45 tr');
    const twice = build([asks('sales', { period: 'day' }), says('Thu 45 tr.'), says('Thu 46 tr.')]);
    expect(await twice.service.ask(5, ask('Thu bao nhiêu?'))).toEqual({ text: NOT_SURE, pages: ['sales'], people: {} });
  });
  it('an AI that only keeps asking is stopped, and has to write at the end', async () => {
    const { service, sent } = build([asks('sales', { period: 'day' }), asks('attendance'), asks('missing_data'), asks('sales', { period: 'day' })]);
    expect((await service.ask(5, ask('?'))).text).toBe(NOT_SURE);
    expect(sent.map((s) => s.last)).toEqual([false, false, false, true]);
  });
  it('what was used before a failure is still counted', async () => {
    const { service, create } = build([asks('attendance'), new Error('away')]);
    await expect(service.ask(5, ask('Ai vắng?'))).rejects.toThrow('away');
    expect(create).toHaveBeenCalledOnce();
  });
  it('stops at the monthly limit without asking the AI', async () => {
    const { service, sent } = build([says('x')], [{ model: 'gpt-6.2-sol', _sum: { tokensIn: 2_500_000, tokensOut: 0 } }]);
    await expect(service.ask(5, ask('Thu bao nhiêu?'))).rejects.toThrow('hết mức chi');
    expect(sent).toEqual([]);
  });
  it('the button: hidden without a key, with a limit of 0 or a wrong one, and before the migration', async () => {
    expect(await build([]).service.status()).toEqual({ on: true });
    expect(await build([], new Error('no table')).service.status()).toEqual({ on: false });
    for (const limit of ['0', 'năm']) {
      vi.stubEnv('ASSISTANT_LIMIT_USD', limit);
      expect(await build([]).service.status()).toEqual({ on: false });
    }
    vi.stubEnv('ASSISTANT_LIMIT_USD', '');
    vi.stubEnv('OPENAI_API_KEY', '');
    expect(await build([]).service.status()).toEqual({ on: false });
  });
});

describe('a spoken question', () => {
  beforeEach(() => void vi.stubEnv('OPENAI_API_KEY', 'test'));
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const clip = (mimetype = 'audio/webm;codecs=opus') => ({ buffer: Buffer.from('sound'), mimetype });
  const openAi = (body: object, status = 200) => {
    const send = vi.fn(async (_url: string, _init: { body: FormData }) => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal('fetch', send);
    return send;
  };

  it('goes out with the street names, comes back as text, and its seconds are written down', async () => {
    const send = openAi({ text: ' Đường A hôm nay thu bao nhiêu? OK. ', usage: { type: 'duration', seconds: 4 } });
    const { service, create } = build([]);
    expect(await service.listen(5, clip())).toEqual({ text: 'Đường A hôm nay thu bao nhiêu? OK.' });
    const [url, { body }] = send.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/audio/transcriptions');
    expect(body.getAll('keywords[]')).toEqual(expect.arrayContaining(['Đường A', 'Đường C', 'doanh thu']));
    expect((body.get('file') as File).name).toBe('a.webm');
    expect(create.mock.calls).toEqual([[{ data: { userId: 5, model: 'gpt-transcribe', tokensIn: 4, tokensOut: 0 } }]]);
  });
  it('words of the app that were heard with the wrong letters are put right', async () => {
    openAi({ text: 'Gianh thu ngày hai lăm tháng mười hai', usage: { seconds: 3 } });
    expect(await build([]).service.listen(5, clip())).toEqual({ text: 'Doanh thu ngày 25/12' });
  });
  it('nothing said = no text; a length that is not given counts as a full minute', async () => {
    openAi({ text: '' });
    const { service, create } = build([]);
    expect(await service.listen(5, clip('audio/mp4'))).toEqual({ text: '' });
    expect(create.mock.calls).toMatchObject([[{ data: { tokensIn: 60 } }]]);
  });
  it('another kind of file, an empty one, or a limit that is reached: nothing is sent', async () => {
    const send = openAi({});
    await expect(build([]).service.listen(5, clip('image/png'))).rejects.toThrow('Không nghe được');
    await expect(build([]).service.listen(5, { buffer: Buffer.alloc(0), mimetype: 'audio/webm' })).rejects.toThrow('Không nghe được');
    await expect(build([], [{ model: 'gpt-transcribe', _sum: { tokensIn: 70_000, tokensOut: 0 } }]).service.listen(5, clip())).rejects.toThrow('hết mức chi');
    expect(send).not.toHaveBeenCalled();
  });
  it('an error of OpenAI is said in plain words and costs nothing', async () => {
    openAi({ error: { message: 'sk-secret' } }, 401);
    const { service, create } = build([]);
    await expect(service.listen(5, clip())).rejects.toThrow('Khóa của trợ lý không đúng');
    expect(create).not.toHaveBeenCalled();
  });
});

it('what the page may send', () => {
  expect(parseAsk({ question: ' Ai trễ? ', before: Array.from({ length: 8 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `${i}`, extra: 1 })) })).toEqual([...[2, 3, 4, 5, 6, 7].map((i) => ({ role: i % 2 ? 'assistant' : 'user', content: `${i}` })), { role: 'user', content: 'Ai trễ?' }]);
  for (const b of [null, {}, { question: ' ' }, { question: 5 }, { question: 'x'.repeat(501) }, { question: 'a', before: [{ role: 'system', content: 'x' }] }, { question: 'a', before: [null] }]) expect(() => parseAsk(b)).toThrow();
});
