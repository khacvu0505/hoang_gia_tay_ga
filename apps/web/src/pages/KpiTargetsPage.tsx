// Chỉ tiêu KPI: one table, one number per branch for the chosen month. Type, Enter, saved (this browser only, no DB).
import { useEffect, useState } from 'react';
import { Alert, App, DatePicker, Table, theme } from 'antd';
import { Page, PageHead, TickBar } from '../look/Look';
import { PageFrame } from '../look/Waiting';
import { phoneRows } from '../look/phoneRows';
import dayjs, { type Dayjs } from 'dayjs';
import { monthTargets, setTarget, useKpiStore } from '../sales/kpiTargets';
import { branchMonth, GROUPS, money, moneyColumn, pct1, SALES_FIRST_MONTH, type BranchMonth, vndExact } from '../sales/sales';
import { TargetInput } from '../sales/TargetInput';
import { useSales } from '../sales/useSales';

const MONTHS_AHEAD = 12;
/** `#/kpi-targets?branch=CN10` (from the branch detail) shows that row. */
const branchFromHash = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('branch');

export function KpiTargetsPage() {
  const { token } = theme.useToken();
  const { message } = App.useApp();
  const { branches, lastDate, days, err } = useSales();
  const store = useKpiStore();
  const [picked, setPicked] = useState<string | null>(null);
  const [focus] = useState(branchFromHash);
  useEffect(() => {
    if (focus && branches) document.querySelector(`[data-row-key="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: 'center' });
  }, [focus, branches]);

  if (err) return <Alert type="error" showIcon title={`Không tải được: ${err}`} />;
  if (!branches) return <PageFrame page="kpi-targets" title="Chỉ tiêu KPI" />;

  // No sổ thu yet: targets can still be set, for the real month.
  const dataMonth = (lastDate ?? dayjs().format('YYYY-MM-DD')).slice(0, 7);
  const month = picked ?? dataMonth;
  const hasSales = lastDate !== null && month === dataMonth; // the API sends the newest month only
  const targets = monthTargets(store, branches.map((b) => b.code), month);
  const rows = branchMonth(branches, hasSales ? days : [], hasSales ? lastDate : `${month}-01`, targets);
  const total = rows.reduce((a, r) => a + r.target, 0);
  const save = (code: string, vnd: number) => {
    setTarget(month, code, vnd);
    message.success(`Đã lưu ${code}: ${money(vnd)}`);
  };

  return (
    <Page>
      <PageHead
        title="Chỉ tiêu KPI"
        actions={
          <DatePicker
          picker="month"
          allowClear={false}
          format="[Tháng] MM/YYYY"
          value={dayjs(`${month}-01`)}
          disabledDate={(d: Dayjs) => d.isBefore(`${SALES_FIRST_MONTH}-01`, 'month') || d.isAfter(dayjs(`${dataMonth}-01`).add(MONTHS_AHEAD, 'month'), 'month')}
          onChange={(d) => d && setPicked(d.format('YYYY-MM'))}
        />
        }
      >
        Gõ số rồi bấm ra ngoài là lưu. Tháng chưa đặt thì dùng số của tháng trước.
      </PageHead>

      <Alert type="info" showIcon title="Số ban đầu là số mẫu. Số bạn sửa chỉ lưu trên trình duyệt này." />

      <Table<BranchMonth>
        size="small"
        rowKey="code"
        dataSource={rows}
        pagination={false}
        onRow={(r) => (r.code === focus ? { style: { background: token.colorPrimaryBg } } : {})}
        title={() => (
          <span title={vndExact(total)}>
            Tổng cả tháng: <b>{money(total)}</b>
          </span>
        )}
        {...phoneRows<BranchMonth>([
          { phone: 'left', title: 'Chi nhánh', dataIndex: 'code', width: 100, render: (v: string) => <b>{v}</b> },
          { phone: 'wide', title: 'Tên', dataIndex: 'name' },
          {
            phone: ['right', 'Chỉ tiêu (triệu)'],
            title: 'Chỉ tiêu (triệu)',
            dataIndex: 'target',
            // A new key when the month or the number changes, so the box starts from the right value.
            render: (v: number, r) => <TargetInput key={`${month}-${v}`} label={`Chỉ tiêu ${r.code}`} value={v} onSave={(vnd) => save(r.code, vnd)} />,
          },
          ...(hasSales
            ? [
                { phone: ['left', 'Đã bán'] as ['left', string], title: 'Đã bán', dataIndex: 'revenueMonth', align: 'right' as const, render: moneyColumn },
                {
                  phone: 'right' as const,
                  title: 'Đạt',
                  dataIndex: 'reached',
                  align: 'right' as const,
                  render: (v: number, r: BranchMonth) => (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }} title={GROUPS.find((g) => g.status === r.status)!.name}>
                      <TickBar share={v} />
                      <span style={{ minWidth: 52 }}>{pct1(v)}</span>
                    </span>
                  ),
                },
              ]
            : []),
        ])}
      />
    </Page>
  );
}
