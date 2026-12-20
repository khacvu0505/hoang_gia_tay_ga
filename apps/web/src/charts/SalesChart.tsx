// Revenue per day, stacked by brand: one y-axis (VND), the 3 brands in palette slots 1–3 (validated as a set of 3,
// light and dark), 2px gap between stacked segments, rounded top, hover tooltip, legend for 3 series.
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { theme } from 'antd';
import dayjs from 'dayjs';
import { useThemeMode } from '../theme';
import { money } from '../sales/sampleSales';
import { useChartText } from './chartText';

const LIGHT = ['#257de0', '#f47230', '#00b894'];
const DARK = ['#338ced', '#e76624', '#00a888'];

export function SalesChart({
  data,
  brands,
  partialDate,
  partialNote,
  perDayTarget,
}: {
  data: ({ date: string } & Record<string, number>)[];
  brands: string[];
  /** Today, not over yet: its bar is drawn lighter so it does not read as a drop. */
  partialDate?: string | null;
  /** "đến 17:06" */
  partialNote?: string;
  /** Even pace to reach the month KPI (month target ÷ days in month): a dashed line. */
  perDayTarget?: number;
}) {
  const { token } = theme.useToken();
  const { dark } = useThemeMode();
  const colors = dark ? DARK : LIGHT;
  const { axis, tooltip, legend } = useChartText();
  return (
    <>
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 20, right: 16, bottom: 0, left: 0 }} barCategoryGap="20%">
        <CartesianGrid stroke={token.colorBorderSecondary} vertical={false} />
        {/* Every other day when there are many (so labels do not touch), counted back from the newest day so it always shows. */}
        <XAxis
          dataKey="date"
          {...axis}
          tickLine={false}
          ticks={data.length > 14 ? data.filter((_, i) => (data.length - 1 - i) % 2 === 0).map((d) => d.date) : undefined}
          tickFormatter={(d: string) => dayjs(d).format('DD/MM')}
        />
        <YAxis {...axis} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => `${Math.round(v / 1_000_000)} tr`} />
        <Tooltip
          {...tooltip}
          cursor={{ fill: token.colorFillTertiary }}
          labelFormatter={(d, items) => {
            const total = (items ?? []).reduce((a, it) => a + Number(it.value ?? 0), 0);
            const part = String(d) === partialDate && partialNote ? ` · ${partialNote} (chưa hết ngày)` : '';
            return `${dayjs(String(d)).format('DD/MM/YYYY')}${part} — tổng ${money(total)}`;
          }}
          // Same order as the stack, top first.
          itemSorter={(it) => -brands.indexOf(String(it.dataKey))}
          formatter={(v, name) => [money(Number(v)), name]}
        />
        <Legend {...legend} itemSorter={null} />
        {brands.map((b, i) => (
          <Bar
            key={b}
            dataKey={b}
            name={b}
            stackId="brand"
            fill={colors[i % colors.length]}
            stroke={token.colorBgContainer}
            strokeWidth={2}
            radius={i === brands.length - 1 ? [4, 4, 0, 0] : 0}
          >
            {data.map((d) => (
              <Cell key={d.date} fillOpacity={d.date === partialDate ? 0.4 : 1} />
            ))}
          </Bar>
        ))}
        {perDayTarget ? (
          <ReferenceLine
            y={perDayTarget}
            stroke={token.colorText}
            strokeDasharray="6 4"
            strokeWidth={1.5}
          />
        ) : null}
      </BarChart>
    </ResponsiveContainer>
    {/* The dashed line's meaning sits under the chart, not inside it: a label in the plot runs over the bars. */}
    {perDayTarget ? (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, fontSize: 12, color: token.colorTextSecondary }}>
        <svg width="22" height="6" aria-hidden>
          <line x1="0" y1="3" x2="22" y2="3" stroke={token.colorText} strokeWidth="1.5" strokeDasharray="6 4" />
        </svg>
        KPI chia đều: cần <b style={{ color: token.colorText }}>{money(perDayTarget)}</b> mỗi ngày
      </div>
    ) : null}
    </>
  );
}

/**
 * One branch over the WHOLE month: revenue added up day by day (blue, 2px, solid) up to today; from there a dotted
 * blue line to the month-end forecast at the current pace; the even-pace KPI line (dashed, text color) to the target.
 * Each line is named at its end with its number, so there is no legend to match colors against.
 */
export function CumulativeChart({
  data,
  target,
  forecast,
}: {
  data: { date: string; total: number; kpiLine: number }[];
  target: number;
  forecast: number;
}) {
  const { token } = theme.useToken();
  const { dark } = useThemeMode();
  const { axis, tooltip } = useChartText();
  const blue = dark ? DARK[0] : LIGHT[0];
  if (data.length === 0) return null;
  const last = data.at(-1)!;
  const end = dayjs(last.date).endOf('month');
  const n = end.date();
  const lastDay = dayjs(last.date).date();
  const actual = new Map(data.map((d) => [d.date, d.total]));
  const rows = Array.from({ length: n }, (_, i) => {
    const date = end.date(i + 1).format('YYYY-MM-DD');
    const day = i + 1;
    return {
      date,
      total: actual.get(date),
      kpiLine: Math.round((target * day) / n),
      forecast: day >= lastDay ? Math.round(last.total + ((forecast - last.total) * (day - lastDay)) / Math.max(1, n - lastDay)) : undefined,
    };
  });
  const lastIdx = rows.findIndex((r) => r.date === last.date);
  // Month-end labels closer than ~10% of the scale would overlap: push the higher one up and the lower one down.
  const close = Math.abs(forecast - target) < Math.max(forecast, target) * 0.1;
  const [kpiNudge, fcNudge] = close ? (forecast >= target ? [11, -11] : [-11, 11]) : [0, 0];
  // A name + number at the end of a line, in text color (the line itself carries the color).
  // `side`: 'right' puts it past the line's end (month-end labels, in the right margin); 'above' sits over the point.
  const endLabel = (index: number, text: string, side: 'right' | 'above', nudge = 0) => (p: { index?: number; x?: number | string; y?: number | string }) =>
    p.index === index ? (
      <text
        x={Number(p.x)}
        y={Number(p.y)}
        dx={side === 'right' ? 8 : -6}
        dy={(side === 'right' ? 4 : -10) + nudge}
        textAnchor={side === 'right' ? 'start' : 'end'}
        fill={token.colorText}
        fontSize={12}
        fontWeight={600}
      >
        {text}
      </text>
    ) : null;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={rows} margin={{ top: 16, right: 112, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={token.colorBorderSecondary} vertical={false} />
        <XAxis dataKey="date" {...axis} tickLine={false} ticks={rows.filter((_, i) => i % 5 === 0 || i === n - 1).map((r) => r.date)} tickFormatter={(d: string) => dayjs(d).format('DD/MM')} />
        <YAxis {...axis} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => `${Math.round(v / 1_000_000)} tr`} />
        <Tooltip
          {...tooltip}
          cursor={{ stroke: token.colorTextQuaternary }}
          labelFormatter={(d) => dayjs(String(d)).format('DD/MM/YYYY')}
          formatter={(v, name) => [money(Number(v)), name]}
        />
        <Line type="linear" dataKey="kpiLine" name="KPI (bán đều mỗi ngày)" stroke={token.colorTextTertiary} strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={false}
          label={endLabel(n - 1, `KPI ${money(target)}`, 'right', kpiNudge)} />
        <Line type="linear" dataKey="forecast" name="Dự kiến (giữ tốc độ)" stroke={blue} strokeWidth={2} strokeDasharray="2 4" dot={false} activeDot={false} connectNulls={false}
          label={endLabel(n - 1, `Dự kiến ${money(forecast)}`, 'right', fcNudge)} />
        <Line type="linear" dataKey="total" name="Đã bán" stroke={blue} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: token.colorBgContainer }} connectNulls={false}
          label={endLabel(lastIdx, `Đã bán ${money(last.total)}`, 'above')} />
      </LineChart>
    </ResponsiveContainer>
  );
}
