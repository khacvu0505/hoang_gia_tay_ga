// One whole split into parts (tall segmented bar): each part a block with its share printed inside,
// a legend with names and counts below, a native tooltip per block. Replaces a donut.
import { theme, Typography } from 'antd';
import { labelInk } from './palette';

export type Part = { key: string; label: string; value: number; color: string };

export function SegmentedBar({ parts, unit = 'người' }: { parts: Part[]; unit?: string }) {
  const { token } = theme.useToken();
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (total === 0) return <Typography.Text type="secondary">Chưa có dữ liệu</Typography.Text>;
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')} style={{ display: 'flex', gap: 2, height: 32 }}>
        {shown.map((p) => {
          const pct = (p.value / total) * 100;
          return (
            <div
              key={p.key}
              title={`${p.label}: ${p.value} ${unit} (${Math.round(pct)}%)`}
              style={{
                width: `${pct}%`,
                background: p.color,
                borderRadius: 4,
                color: labelInk(p.color),
                fontSize: 12,
                fontWeight: 600,
                lineHeight: '32px',
                paddingInline: 6,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
              }}
            >
              {pct >= 9 ? `${Math.round(pct)}%` : ''}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 10 }}>
        {parts.map((p) => (
          <span key={p.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: token.colorText }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: p.color }} />
            {p.label} <b>{p.value}</b>
            <span style={{ color: token.colorTextSecondary }}>· {Math.round((p.value / total) * 100)}%</span>
          </span>
        ))}
      </div>
    </div>
  );
}
