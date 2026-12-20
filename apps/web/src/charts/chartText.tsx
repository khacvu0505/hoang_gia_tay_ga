// Shared text styling for all charts (axis ticks, tooltip, legend).
import { theme } from 'antd';

/** Shared look: text in text colors (never the series color), "Trễ: 14" without a space before the colon. */
export function useChartText() {
  const { token } = theme.useToken();
  return {
    axis: { stroke: token.colorBorder, tick: { fill: token.colorTextSecondary, fontSize: 12 } },
    tooltip: {
      contentStyle: { background: token.colorBgElevated, border: `1px solid ${token.colorBorderSecondary}`, borderRadius: 8 },
      labelStyle: { color: token.colorText, fontWeight: 600 },
      itemStyle: { color: token.colorText },
      separator: ': ',
    },
    legend: {
      wrapperStyle: { fontSize: 13 },
      formatter: (v: string) => <span style={{ color: token.colorText }}>{v}</span>,
    },
  };
}
