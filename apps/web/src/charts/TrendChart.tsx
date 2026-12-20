// Late and absent over time: one y-axis (people), 2px lines, crosshair tooltip, legend for 2 series.
// Day view = people per day. Week view = average people per working day (see dashboard/trend.ts).
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { theme } from 'antd';
import { useThemeMode } from '../theme';
import { STATUS_LABEL, statusColors } from './palette';
import { useChartText } from './chartText';

/** Day view: counts. Week view: average per working day (`days` days), with the week totals for the tooltip. */
export type TrendPoint = { label: string; late: number; absent: number; days: number; lateTotal?: number; absentTotal?: number };

/** Points are shown as dots up to this many; beyond that the line alone reads better. */
const DOTS_UP_TO = 14;
const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

/** `mark`: the x label of the day being viewed above ("19/12"), drawn as a thin vertical line. */
export function TrendChart({ data, grain, mark }: { data: TrendPoint[]; grain: 'day' | 'week'; mark?: string }) {
  const { token } = theme.useToken();
  const { dark } = useThemeMode();
  const c = statusColors(dark);
  const { axis, tooltip, legend } = useChartText();
  const dot = (color: string) => (data.length <= DOTS_UP_TO ? { r: 4, fill: color, strokeWidth: 2, stroke: token.colorBgContainer } : false);
  const active = { r: 5, strokeWidth: 2, stroke: token.colorBgContainer };
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid stroke={token.colorBorderSecondary} vertical={false} />
        {/* Side padding keeps the first and last labels ("Tuần 14/12 (3 ngày)") inside the card. */}
        <XAxis
          dataKey="label"
          {...axis}
          tickLine={false}
          padding={{ left: 28, right: grain === 'week' ? 56 : 20 }}
          interval="preserveStartEnd"
        />
        <YAxis allowDecimals={grain === 'week'} {...axis} tickLine={false} axisLine={false} />
        <Tooltip
          {...tooltip}
          cursor={{ stroke: token.colorTextQuaternary }}
          labelFormatter={(label, items) => {
            const p = items?.[0]?.payload as TrendPoint | undefined;
            return grain === 'week' && p ? `${label} · ${p.days} ngày có dữ liệu` : label;
          }}
          formatter={(v, name, item) => {
            if (grain === 'day') return [`${v} người`, name];
            const p = item.payload as TrendPoint;
            const key = item.dataKey === 'late' ? 'late' : 'absent';
            const total = key === 'late' ? p.lateTotal : p.absentTotal;
            const prev = data[data.indexOf(p) - 1]; // the week before, if it is in the range
            return [`${num(Number(v))} người/ngày${prev ? ` · tuần trước ${num(prev[key])}` : ''} (tổng ${total} lượt)`, name];
          }}
        />
        <Legend {...legend} />
        {mark && data.some((d) => d.label === mark) && (
          <ReferenceLine
            x={mark}
            stroke={token.colorTextTertiary}
            strokeDasharray="3 3"
            label={{ value: 'đang xem', position: 'top', fill: token.colorTextSecondary, fontSize: 12 }}
          />
        )}
        <Line type="linear" dataKey="late" name={STATUS_LABEL.late} stroke={c.late} strokeWidth={2} dot={dot(c.late)} activeDot={active} />
        <Line type="linear" dataKey="absent" name={STATUS_LABEL.absent} stroke={c.absent} strokeWidth={2} dot={dot(c.absent)} activeDot={active} />
      </LineChart>
    </ResponsiveContainer>
  );
}
