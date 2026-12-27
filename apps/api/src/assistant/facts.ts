// What the assistant can know: four read-only questions to our own services. Everything is added up, sorted and counted here and given as
// ready text ("243,9 tr"), so the AI only copies. Staff are given as codes ("#NV019"), never by name. Customers are not here at all.
import { Injectable } from '@nestjs/common';
import { DashboardService } from '../dashboard/dashboard.service.js';
import { ErrorsService } from '../errors/errors.service.js';
import { addSides, changeOf, type Side } from '../sales/change.js';
import { isDay, PERIODS, type PeriodKey } from '../sales/periods.js';
import { onlyWaits } from '../sales/sales.sql.js';
import { SalesService, vnToday } from '../sales/sales.service.js';
import { type Chart, list } from './chart.js';
import { addDays, address, change, day, money, oneDecimal, percent, range } from './words.js';

export const SALES_PERIODS = ['day', ...PERIODS] as const;
type SalesPeriod = (typeof SALES_PERIODS)[number];
export type Branch = { id: number; code: string; name: string };
export type Args = Record<string, unknown>;
export type Fact = Record<string, unknown>;
/** Takes the chart that belongs to an answer; it is kept apart from the facts, which go to the AI. */
export type Draw = (chart: Chart) => void;

const LATE_OFTEN = 3; // times in the period, as in "Cần chú ý"
const MAX_PEOPLE = 10;
/** The # tells a code from an amount, whatever the client's codes look like; the web puts the name in its place. */
const mark = (code: string) => `#${code}`;

/** "tháng 12/2026": by its name, because the day asked about can be in an older month. */
function periodName(period: PeriodKey, date: string): string {
  const [y, m] = [date.slice(0, 4), Number(date.slice(5, 7))];
  return { days3: '3 ngày', days7: '7 ngày', month: `tháng ${m}/${y}`, quarter: `quý ${Math.ceil(m / 3)}/${y}`, year: `năm ${y}` }[period];
}

type Show = (chart: Chart | undefined) => void;

@Injectable()
export class Facts {
  constructor(
    private readonly sales: SalesService,
    private readonly dashboard: DashboardService,
    private readonly errors: ErrorsService,
  ) {}

  branches(): Promise<Branch[]> {
    return this.dashboard.branches();
  }

  /** The days the answers are about; said to the AI at the start. */
  async newest(): Promise<{ today: string; sales: string | null; attendance: string | null }> {
    const [s, a] = await Promise.all([this.sales.days(), this.dashboard.meta()]);
    return { today: vnToday(), sales: s.lastDate, attendance: a?.lastDate ?? null };
  }

  /** Runs one question by name. A wrong argument is answered in words, so the AI can correct itself. */
  async get(name: string, args: Args, draw: Draw = () => {}): Promise<Fact> {
    const branches = await this.branches();
    const code = typeof args.branch === 'string' && args.branch.trim() ? args.branch.trim().toUpperCase() : null;
    const branch = code ? branches.find((b) => b.code === code) : undefined;
    if (code && !branch) return { problem: `Không có chi nhánh ${code}.` };
    const show = (chart: Chart | undefined) => chart && draw(chart);
    const text = (k: string): string | null => (typeof args[k] === 'string' ? args[k] : null);
    const wrong = ['date', 'from', 'to'].map(text).find((d): boolean => d !== null && !isDay(d));
    if (wrong !== undefined) return { problem: `Ngày "${wrong}" không đúng, cần dạng YYYY-MM-DD.` };
    if (name === 'sales') {
      const period = SALES_PERIODS.find((p) => p === args.period);
      return period ? this.salesOf(period, text('date'), branches, branch, text('chart'), show) : { problem: 'Kỳ không đúng.' };
    }
    if (name === 'attendance') return this.attendanceOf(text('date'), branch, text('chart'), show);
    if (name === 'often_late') return this.oftenLate(text('from'), text('to'), branch, text('chart'), show);
    if (name === 'missing_data') return this.missingData(branches);
    return { problem: `Không có phần "${name}".` };
  }

  private async salesOf(period: SalesPeriod, asked: string | null, branches: Branch[], only: Branch | undefined, chart: string | null, show: Show): Promise<Fact> {
    const { lastDate } = await this.sales.days();
    if (!lastDate) return { problem: 'Chưa có sổ thu nào được duyệt.' };
    const date = asked ?? lastDate;
    if (date > lastDate) return { problem: `Chưa có số liệu doanh thu cho ${day(date)}. Ngày mới nhất có sổ thu: ${day(lastDate)}.` };

    const key: PeriodKey = period === 'day' ? 'days7' : period;
    const [compared, rows] = await Promise.all([this.sales.compare(date), this.sales.day(date)]);
    const p = compared.find((x) => x.key === key)!;
    // A page whose lines all still wait has no revenue yet: left out, and named apart from the branches without a sổ thu.
    const known = new Map(rows.filter((r) => !onlyWaits(r)).map((r) => [r.code, r]));
    const waits = rows.filter(onlyWaits).map((r) => r.code);
    const sides = new Map<string, Side>();
    if (period === 'day') {
      // The last column of the 7 days is this day next to the same weekday of the week before.
      const bars = new Map(p.branches.map((b) => [b.code, b.bars.at(-1)!]));
      for (const [code, r] of known) {
        const [now, before] = bars.get(code) ?? [0, 0];
        sides.set(code, { days: 1, matched: before > 0 ? 1 : 0, total: r.revenue, now, before });
      }
    } else for (const b of p.branches) sides.set(b.code, b);

    const mine = branches.filter((b) => (!only || b.id === only.id) && sides.has(b.code));
    const when = period === 'day' ? day(date) : `${periodName(period, date)} (${range(p.from, p.to)})`;
    if (!mine.length) return { problem: `Không có sổ thu${only ? ` của ${only.code}` : ''} cho ${when}.` };

    const all = addSides(mine.map((b) => sides.get(b.code)!));
    const share = changeOf(all);
    // The rank is among all branches, also when the question is about one.
    const ranked = branches.filter((b) => sides.has(b.code)).sort((a, b) => sides.get(b.code)!.total - sides.get(a.code)!.total);
    const rank = (b: Branch) => ranked.indexOf(b) + 1;
    const byChange = mine.map((b) => ({ b, side: sides.get(b.code)!, share: changeOf(sides.get(b.code)!) }));
    if (share === null) byChange.sort((x, y) => rank(x.b) - rank(y.b));
    else byChange.sort((x, y) => (x.share ?? Infinity) - (y.share ?? Infinity));
    const movers = (sign: number) => byChange.filter((x) => x.share !== null && Math.sign(Math.round(x.share * 1000)) === sign);
    const noPage = branches.filter((b) => (!only || b.id === only.id) && !known.has(b.code) && !waits.includes(b.code)).map((b) => b.code);
    const waiting = branches.filter((b) => (!only || b.id === only.id) && waits.includes(b.code)).map((b) => b.code);

    const against = period === 'day' ? day(addDays(date, -7)) : range(p.beforeFrom, p.beforeTo);
    if (chart === 'biggest_drop' || chart === 'biggest_rise') {
      const down = chart === 'biggest_drop';
      const rows = (down ? movers(-1) : movers(1).reverse()).map(({ b, share: x }) => ({ code: b.code, label: address(b.name), value: Math.abs(x!), text: percent(Math.abs(x!)) }));
      show(list('branch', down ? 'down' : 'up', down ? 'Giảm nhiều nhất' : 'Tăng nhiều nhất', `${when}, so với ${against}`, rows, `chi nhánh ${down ? 'giảm' : 'tăng'}`));
    } else if (chart === 'highest_revenue' || chart === 'lowest_revenue') {
      const high = chart === 'highest_revenue';
      const order = only ? [] : high ? ranked : [...ranked].reverse();
      const rows = order.map((b) => ({ code: b.code, label: address(b.name), value: sides.get(b.code)!.total, text: money(sides.get(b.code)!.total) }));
      show(list('branch', 'plain', high ? 'Doanh thu cao nhất' : 'Doanh thu thấp nhất', when, rows, 'chi nhánh'));
    } else if (chart === 'over_time' && period !== 'day' && share !== null && p.bars.length > 1) {
      const sum = (i: number, side: 0 | 1) => p.branches.filter((b) => !only || b.code === only.code).reduce((a, b) => a + b.bars[i][side], 0);
      show({ kind: 'periods', period: p.key, title: only ? `Doanh thu ${only.code}, ${address(only.name)}` : 'Doanh thu', about: `${range(p.from, p.to)}, so với ${against}`, to: p.to, bars: p.bars.map((b, i) => ({ ...b, now: sum(i, 0), before: sum(i, 1) })) });
    }
    return {
      period: when,
      revenue: money(all.total),
      ...(period === 'day' ? { visits: mine.reduce((a, b) => a + known.get(b.code)!.visits, 0) } : {}),
      comparison:
        share === null
          ? 'Chưa đủ số liệu kỳ trước để so sánh.'
          : {
              against,
              before: money(all.before),
              change: change(share),
              difference: money(Math.abs(all.now - all.before)),
              // Only the days with a sổ thu on both sides are compared, so this can be less than the revenue above.
              ...(all.matched < all.days ? { compared_part_of_revenue: money(all.now), compared_days: `${Math.floor((all.matched / all.days) * 100)}% số ngày, các ngày còn lại kỳ trước chưa có sổ thu` } : {}),
            },
      ...(only
        ? { branch: only.code, name: only.name, revenue_rank: `${rank(only)}/${ranked.length}` }
        : {
            branches_with_data: mine.length,
            ...(share === null ? {} : { branches_up: movers(1).length, branches_down: movers(-1).length }),
            [share === null ? 'branches_highest_revenue_first' : 'branches_from_biggest_drop_to_biggest_rise']: byChange.map(({ b, side, share: x }) => ({
              code: b.code,
              name: b.name,
              revenue: money(side.total),
              revenue_rank: rank(b),
              ...(x === null ? {} : { change: change(x) }),
            })),
          }),
      no_ledger_on_last_day: { day: day(date), count: noPage.length, branches: noPage },
      ledger_waits_for_approval_on_last_day: { day: day(date), count: waiting.length, branches: waiting },
    };
  }

  private async attendanceOf(asked: string | null, only: Branch | undefined, chart: string | null, show: Show): Promise<Fact> {
    const meta = await this.dashboard.meta();
    if (!meta) return { problem: 'Chưa có số liệu chấm công.' };
    const date = asked ?? meta.lastDate;
    const [days, branches, late, absent] = await Promise.all([
      this.dashboard.days(addDays(date, -13), date, only?.id),
      this.dashboard.branchDay(date, only?.id),
      this.dashboard.people(date, only?.id, 'late'),
      this.dashboard.people(date, only?.id, 'absent'),
    ]);
    const d = days.find((x) => x.date === date);
    if (!d) return { problem: `Không có dữ liệu chấm công cho ${day(date)}. Ngày mới nhất: ${day(meta.lastDate)}.` };
    const average = (k: 'late' | 'absent') => oneDecimal(days.reduce((a, x) => a + x[k], 0) / days.length);
    const notSent = branches.filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0).map((b) => b.code);
    const where = only ? `${only.code}, ` : '';
    if (chart === 'late_people') show(list('staff', 'plain', 'Trễ nhiều phút nhất', `${where}${day(date)}`, late.map((p) => ({ code: p.code, label: p.branchCode, value: p.lateMin, text: `${p.lateMin} phút` })), 'người trễ'));
    if (chart === 'last_14_days' && days.length > 2) show({ kind: 'days', title: 'Trễ và vắng mỗi ngày', about: `${where}${range(days[0].date, date)}`, days: days.map((x) => ({ date: x.date, late: x.late, absent: x.absent })) });
    const closed = branches.filter((b) => b.sourceStatus === 'closed').map((b) => ({ code: b.code, reason: b.closedReason }));
    return {
      day: day(date),
      present_of_staff: `${d.present}/${d.staffTotal}`,
      late: d.late,
      absent: d.absent,
      on_day_off_not_absent_not_in_staff: d.off,
      left_early: d.early,
      no_check_out: d.missingOut,
      average_per_day: { days: days.length, late: average('late'), absent: average('absent') },
      branches_with_late_or_absent: branches.filter((b) => b.sourceStatus === 'received' && b.late + b.absent > 0).map((b) => ({ code: b.code, name: b.name, present_of_staff: `${b.present}/${b.staffTotal}`, late: b.late, absent: b.absent })),
      late_people_most_minutes_first: late.map((p) => ({ staff: mark(p.code), branch: p.branchCode, minutes_late: p.lateMin, came_at: p.firstIn })),
      absent_people: absent.map((p) => ({ staff: mark(p.code), branch: p.branchCode })),
      not_sent: { count: notSent.length, branches: notSent },
      closed,
    };
  }

  private async oftenLate(from: string | null, to: string | null, only: Branch | undefined, chart: string | null, show: Show): Promise<Fact> {
    const meta = await this.dashboard.meta();
    if (!meta) return { problem: 'Chưa có số liệu chấm công.' };
    const end = to && to < meta.lastDate ? to : meta.lastDate;
    const start = from ?? addDays(end, -6);
    if (start > end) return { problem: `Không có dữ liệu chấm công từ ${day(start)}. Ngày mới nhất: ${day(meta.lastDate)}.` };
    if (addDays(start, 365) < end) return { problem: 'Khoảng ngày quá dài, tối đa một năm.' };
    const people = await this.dashboard.topLate(start, end, 50, only?.id);
    if (chart === 'people') show(list('staff', 'plain', 'Trễ nhiều lần nhất', `${only ? `${only.code}, ` : ''}${range(start, end)}`, people.map((p) => ({ code: p.code, label: p.branchCode, value: p.lateDays, text: `${p.lateDays} lần` })), 'người có đi trễ'));
    const often = people.filter((p) => p.lateDays >= LATE_OFTEN).length;
    return {
      period: range(start, end),
      people_late_3_times_or_more: often === 50 ? 'từ 50 người trở lên' : often, // the query gives 50 at most
      // Ties are easy to overlook, so the first place is given with everyone in it.
      most_often: people.length ? { times: people[0].lateDays, everyone: people.filter((p) => p.lateDays === people[0].lateDays).map((p) => mark(p.code)) } : 'Không có ai trễ.',
      people_most_often_first: people.slice(0, MAX_PEOPLE).map((p) => ({ staff: mark(p.code), branch: p.branchCode, times: p.lateDays, minutes_together: p.lateMin })),
    };
  }

  private async missingData(branches: Branch[]): Promise<Fact> {
    const [s, meta, rows] = await Promise.all([this.sales.days(), this.dashboard.meta(), this.errors.answers()]);
    const has = new Map(s.days.filter((r) => r.date === s.lastDate).map((r) => [r.code, r]));
    const noPage = branches.filter((b) => !has.has(b.code));
    const waits = branches.filter((b) => has.has(b.code) && onlyWaits(has.get(b.code)!));
    const sent = meta ? await this.dashboard.branchDay(meta.lastDate) : [];
    const notSent = sent.filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0);
    const names = (list: { code: string; name: string }[]) => list.map((b) => ({ code: b.code, name: b.name }));
    return {
      ledger: s.lastDate ? { newest_day: day(s.lastDate), branches_without_ledger: noPage.length, which: names(noPage), branches_waiting_for_approval: waits.length, which_wait: names(waits) } : 'Chưa có sổ thu nào.',
      ledger_lines_waiting_for_approval: { lines: s.waiting.lines, money: money(s.waiting.money), note: 'Chưa tính vào doanh thu.' },
      attendance: meta ? { newest_day: day(meta.lastDate), branches_not_sent: notSent.length, which: names(notSent) } : 'Chưa có số liệu chấm công.',
      attendance_questions_waiting_for_an_answer: rows,
    };
  }
}
