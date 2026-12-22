// The statistic cards the dashboard can show. Step 7e lets each browser pick and order them.
export type DayRow = {
  date: string;
  staffTotal: number;
  present: number;
  late: number;
  absent: number;
  early: number;
  missingOut: number;
  branchesMissing: number;
  branchesClosed: number; // Lịch nghỉ chi nhánh: closed that day, not counted in staffTotal
  avgLateMin: number | null;
};

export type KpiContext = { today: DayRow; prev: DayRow | null; openErrors: number };

export type Kpi = {
  key: string;
  title: string;
  /** Main number, already formatted. */
  value: (c: KpiContext) => string;
  /** Small line under the number. */
  sub?: (c: KpiContext) => string;
};

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');

export const KPIS: Kpi[] = [
  {
    key: 'present',
    title: 'Có mặt',
    value: (c) => `${c.today.present}/${c.today.staffTotal}`,
    sub: (c) =>
      `${pct(c.today.present, c.today.staffTotal)} nhân viên đã chấm công` +
      (c.today.branchesClosed > 0 ? ` · ${c.today.branchesClosed} chi nhánh nghỉ` : '') +
      (c.today.branchesMissing > 0 ? ` · ${c.today.branchesMissing} chi nhánh chưa gửi` : ''),
  },
  {
    key: 'late',
    title: 'Đi trễ',
    value: (c) => String(c.today.late),
    sub: (c) => `${pct(c.today.late, c.today.present)} số người có mặt`,
  },
  {
    key: 'absent',
    title: 'Vắng',
    value: (c) => String(c.today.absent),
    sub: (c) => `không chấm công · ${pct(c.today.absent, c.today.staffTotal)} nhân viên`,
  },
  {
    key: 'early',
    title: 'Về sớm',
    value: (c) => String(c.today.early),
    sub: () => 'chấm ra trước giờ tan ca',
  },
  {
    key: 'missingOut',
    title: 'Thiếu giờ ra',
    value: (c) => String(c.today.missingOut),
    sub: () => 'có chấm vào, không chấm ra',
  },
  {
    key: 'onTimeRate',
    title: 'Tỉ lệ đúng giờ',
    value: (c) => pct(c.today.present - c.today.late, c.today.present),
    sub: () => 'số người có mặt mà không đi trễ',
  },
  {
    key: 'avgLateMin',
    title: 'Trễ trung bình',
    value: (c) => (c.today.avgLateMin === null ? '—' : `${c.today.avgLateMin} phút`),
    sub: () => 'tính trên những người đi trễ',
  },
  {
    key: 'branchesMissing',
    title: 'Chi nhánh chưa gửi',
    value: (c) => String(c.today.branchesMissing),
    sub: () => 'chưa có dữ liệu chấm công ngày này',
  },
  {
    key: 'openErrors',
    title: 'Dòng chấm công cần xử lý',
    value: (c) => String(c.openErrors),
    sub: () => 'tính trên mọi file, không theo ngày đang xem',
  },
];

export const DEFAULT_KPI_KEYS = ['present', 'late', 'absent', 'early', 'missingOut'];
