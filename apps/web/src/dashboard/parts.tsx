// Small pieces shared by Tổng quan (company) and Chấm công.
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Card, Space, Tag, theme, Typography } from 'antd';
import { go } from '../App';
import { companyClosedReason, loadClosures, type Closure } from '../closures/closures';
import { StaffLink } from '../search/staffLink';
import type { Attention } from './attendanceDay';
import type { Kpi, KpiContext } from './kpis';
import { attendanceNote } from './workdays';

/**
 * The line under the header: which days have no data when the newest attendance day is not today (grey).
 * Whole-company closures (Lịch nghỉ chi nhánh) are named instead: "…: cả công ty nghỉ (Tết)".
 */
export function AttendanceNoteLine({ lastDate }: { lastDate?: string | null }) {
  const { token } = theme.useToken();
  const [closures, setClosures] = useState<Closure[]>([]);
  useEffect(() => {
    let alive = true;
    // If this fails the line just keeps the plain wording.
    loadClosures().then((c) => alive && setClosures(c), () => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!lastDate) return null;
  // Real today in Vietnam, not the computer's own time zone.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const note = attendanceNote(lastDate, today, (d) => companyClosedReason(closures, d));
  if (!note) return null;
  return (
    <div style={{ marginTop: 4, fontSize: 13, color: token.colorTextSecondary }}>
      ⓘ {note} <a onClick={() => go('upload')}>Nhập chấm công ›</a>
    </div>
  );
}

export function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}

/** One number card. No day-to-day comparison: ±2 people is normal noise; the 14-day chart shows the trend.
 * With `onOpen` the whole card is a button (mouse, Tab + Enter / Space). */
export function KpiCard({ kpi, ctx, onOpen }: { kpi: Kpi; ctx: KpiContext; onOpen?: () => void }) {
  const { token } = theme.useToken();
  const button = onOpen && {
    hoverable: true,
    role: 'button',
    tabIndex: 0,
    'aria-label': `${kpi.title}: ${kpi.value(ctx)}. Xem chi tiết`,
    onClick: onOpen,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); // Space would scroll the page
      onOpen();
    },
  };
  return (
    <Card size="small" style={{ height: '100%' }} {...button}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <Typography.Text type="secondary" style={{ fontSize: 12, letterSpacing: 0.4 }}>
          {kpi.title.toUpperCase()}
        </Typography.Text>
        {onOpen && <span style={{ fontSize: 12, color: token.colorLink, whiteSpace: 'nowrap' }}>Xem ›</span>}
      </div>
      <div style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.3, color: token.colorText }}>{kpi.value(ctx)}</div>
      {kpi.sub && (
        <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
          {kpi.sub(ctx)}
        </Typography.Text>
      )}
    </Card>
  );
}

/** Plain list rows with a thin line between them (antd List is deprecated in 6.6+). */
export function Rows({ children }: { children: ReactNode }) {
  return <div>{children}</div>;
}

export function RowItem({ children }: { children: ReactNode }) {
  const { token } = theme.useToken();
  return <div style={{ padding: '8px 0', borderBottom: `1px solid ${token.colorBorderSecondary}` }}>{children}</div>;
}

export function AttentionList({ items }: { items: Attention[] }) {
  if (items.length === 0) return <Typography.Text type="secondary">Không có gì cần chú ý.</Typography.Text>;
  return (
    <Rows>
      {items.map((a) => (
        <RowItem key={a.key}>
          <Space align="start">
            <Tag color={a.tagColor ?? 'warning'}>⚠ {a.tag}</Tag>
            <span>
              {a.staff && <StaffLink id={a.staff.id}>{a.staff.label}</StaffLink>}
              {a.text}
              {(a.toErrors || a.open) && (
                <a style={{ marginLeft: 8 }} onClick={a.open ?? (() => go('errors'))}>
                  Xem
                </a>
              )}
            </span>
          </Space>
        </RowItem>
      ))}
    </Rows>
  );
}
