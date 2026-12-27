// Above the numbers of a branch: which branch, which month, and "Thêm" for what is seldom needed (any days, the Excel file).
import { useState } from 'react';
import { Button, DatePicker, Modal, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { rangePresets } from '../../dashboard/datePresets';
import { ONLY_LOOK } from '../../overview/ItemsWindow';
import { DAY_FORMATS } from '../../text';
import { type BranchMonthData, monthName, type MonthsData, type Span } from '../branch';
import type { SalesBranch } from '../sales';
import { ExcelButton } from './ExcelButton';

type Props = { branch: SalesBranch; branches: SalesBranch[]; data: BranchMonthData; months: MonthsData | null; onOpen: (code: string, span: Span | null) => void; span: Span | null };
export function BranchHead({ branch, branches, data, months, span, onOpen }: Props) {
  const [more, setMore] = useState(false);
  const { code } = branch;
  const all = months?.all ?? [];
  const newest = data.lastDate?.slice(0, 7);
  const first = all.length ? `${all[0]}-01` : null; // null: the months are not there yet
  const choose = (s: Span | null) => {
    setMore(false);
    onOpen(code, s);
  };
  return (
    <div className="sl-pick">
      <Select
        className="cn"
        showSearch={{ optionFilterProp: 'label' }}
        aria-label="Đổi chi nhánh"
        value={code}
        onChange={(c) => onOpen(c, span)}
        options={branches.map((b) => ({ value: b.code, label: `${b.code} ${b.name.split(' · ').at(-1)}` }))}
      />
      {data.to && (
        <>
          <DatePicker
            picker="month"
            aria-label="Chọn tháng"
            allowClear={false}
            format="[Tháng] MM/YYYY"
            placeholder="Chọn tháng"
            value={data.month ? dayjs(`${data.month}-01`) : null}
            disabledDate={(d: Dayjs) => d.format('YYYY-MM') > newest! || (all.length > 0 && d.format('YYYY-MM') < all[0])}
            onChange={(d) => d && onOpen(code, d.format('YYYY-MM'))}
          />
          <Button onClick={() => setMore(true)}>Thêm</Button>
          {data.month !== newest && (
            <Button className="cn" onClick={() => onOpen(code, null)}>
              Về tháng {monthName(newest!)}
            </Button>
          )}
          <Modal open={more} onCancel={() => setMore(false)} footer={null} mask={ONLY_LOOK} width={440} title={branch.name.split(' · ').at(-1)}>
            <div className="sl-more">
              <div>
                <p>Xem những ngày khác</p>
                <DatePicker.RangePicker
                  aria-label="Chọn ngày muốn xem"
                  format={DAY_FORMATS}
                  placeholder={['Từ ngày', 'Đến ngày']}
                  value={data.month ? null : [dayjs(data.from), dayjs(data.to)]}
                  presets={rangePresets({ firstDate: first ?? `${newest}-01`, lastDate: data.lastDate! }).filter((p) => !['Tháng này', 'Tháng trước', 'Toàn bộ'].includes(p.label))}
                  disabledDate={(d: Dayjs, { from }) => d.isAfter(data.lastDate, 'day') || (first !== null && d.isBefore(first, 'day')) || (!!from && Math.abs(d.diff(from, 'day')) >= 366)}
                  onChange={(v) => choose(v?.[0] && v[1] ? [v[0].format('YYYY-MM-DD'), v[1].format('YYYY-MM-DD')] : null)}
                />
              </div>
              <div>
                <p>Tải số liệu đang xem về máy</p>
                <ExcelButton branch={branch} data={data} months={months} />
              </div>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}
