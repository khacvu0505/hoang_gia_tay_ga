// One branch in Kinh doanh: month so far against the KPI line, what is left, the forecast,
// and how it compares with its brand.
import { lazy, Suspense } from 'react';
import { Descriptions, Drawer, Grid, Spin, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { go } from '../App';
import { cumulative, pct1, money, vndExact, type BranchDaySales, type BranchMonth, type PaceStatus } from './sales';

const CumulativeChart = lazy(() => import('../charts/SalesChart').then((m) => ({ default: m.CumulativeChart })));

const PACE_TAG: Record<PaceStatus, { color: string; text: string }> = {
  ahead: { color: 'success', text: 'Đúng tiến độ' },
  near: { color: 'warning', text: 'Hơi chậm' },
  behind: { color: 'error', text: 'Chậm' },
};

export function BranchSalesDrawer({
  branch,
  all,
  days,
  date,
  pace,
  onClose,
}: {
  branch: BranchMonth | null;
  all: BranchMonth[];
  days: BranchDaySales[];
  date: string;
  pace: number;
  onClose: () => void;
}) {
  const wide = Grid.useBreakpoint().md;
  const sameBrand = branch ? all.filter((b) => b.brand === branch.brand) : [];
  const brandReached = sameBrand.reduce((a, b) => a + b.revenueMonth, 0) / Math.max(1, sameBrand.reduce((a, b) => a + b.target, 0));
  return (
    <Drawer open={branch !== null} onClose={onClose} size={wide ? 640 : '100%'} title={branch ? `${branch.code} – ${branch.name}` : ''}>
      {branch && (
        <>
          <Typography.Paragraph type="secondary" style={{ marginTop: -8 }}>
            Tháng {dayjs(date).format('MM/YYYY')} đến ngày {dayjs(date).format('DD/MM')}
          </Typography.Paragraph>
          <Suspense fallback={<Spin />}>
            <CumulativeChart data={cumulative(days, branch.code, date, branch.target)} target={branch.target} forecast={branch.forecast} />
          </Suspense>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
            Nét liền = đã bán · chấm chấm = dự kiến nếu giữ tốc độ · nét đứt = KPI bán đều mỗi ngày. Xanh nằm dưới nét đứt = đang chậm.
          </Typography.Paragraph>
          <Descriptions size="small" bordered column={1} styles={{ label: { width: wide ? 190 : 110 } }}>
            <Descriptions.Item label="Tiến độ">
              <b>{pct1(branch.reached)}</b> KPI · cần {pct1(pace)}{' '}
              <Tag color={PACE_TAG[branch.status].color} style={{ marginInlineStart: 8 }}>
                {PACE_TAG[branch.status].text}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Doanh thu tháng / KPI">
              {money(branch.revenueMonth)} / {money(branch.target)}
              <a style={{ marginLeft: 8 }} onClick={() => go('kpi-targets', `branch=${branch.code}`)}>
                Sửa chỉ tiêu
              </a>
            </Descriptions.Item>
            <Descriptions.Item label="Còn thiếu">
              {branch.remaining > 0 ? `${money(branch.remaining)} trong ${branch.daysLeft} ngày còn lại` : 'Đã đạt KPI tháng'}
            </Descriptions.Item>
            <Descriptions.Item label="Cần bán mỗi ngày">
              {branch.needPerDay === null || branch.remaining === 0 ? '—' : `${money(branch.needPerDay)} (trung bình hiện tại ${money(branch.revenueMonth / dayjs(date).date())})`}
            </Descriptions.Item>
            <Descriptions.Item label="Dự kiến cuối tháng">
              {money(branch.forecast)} · <b>{pct1(branch.forecastReached)}</b> KPI (nếu giữ tốc độ hiện tại)
            </Descriptions.Item>
            <Descriptions.Item label={`So với ${branch.brand}`}>
              Cả thương hiệu đạt {pct1(brandReached)} KPI ({sameBrand.length} chi nhánh)
            </Descriptions.Item>
            <Descriptions.Item label="Số lượt thu">
              {branch.visitsMonth.toLocaleString('vi-VN')}
              {branch.visitsMonth > 0 && ` · trung bình ${vndExact(Math.round(branch.revenueMonth / branch.visitsMonth / 1000) * 1000)} mỗi lượt`}
            </Descriptions.Item>
            {branch.missing.length > 0 && (
              <Descriptions.Item label="Chưa có sổ thu">
                {branch.missing.length} ngày: {branch.missing.map((d) => dayjs(d).format('DD/MM')).join(', ')}. Các ngày này đang tính là 0.
              </Descriptions.Item>
            )}
          </Descriptions>
        </>
      )}
    </Drawer>
  );
}
