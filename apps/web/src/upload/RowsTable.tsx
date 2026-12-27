// Attendance rows the app could not take in, as the file wrote them, with what can be done about each.
import type { ReactNode } from 'react';
import { Table, Tag, Typography } from 'antd';
import { REASON_LABEL, type Field } from '../api';
import { phoneRows } from '../look/phoneRows';
import { showTime, showType } from '../plainText';
import type { ErrorRow } from './FixRowModal';

const FIELDS: Field[] = ['staff_code', 'branch_code', 'punch_time', 'type'];
const COLUMN_TITLE: Record<Field, string> = { staff_code: 'Mã NV', branch_code: 'Chi nhánh', punch_time: 'Giờ chấm', type: 'Vào / Ra' };

function cell(f: Field, r: ErrorRow) {
  const v = r.payload[f];
  if (!v) return <Typography.Text type="danger">(trống)</Typography.Text>;
  return f === 'punch_time' ? showTime(v) : f === 'type' ? showType(v) : v;
}

export function RowsTable({ rows, loading, actions }: { rows: ErrorRow[]; loading?: boolean; actions: (r: ErrorRow) => ReactNode }) {
  return (
    <Table<ErrorRow>
      size="small"
      rowKey="id"
      loading={loading}
      dataSource={rows}
      pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
      locale={{ emptyText: 'Không có dòng nào' }}
      {...phoneRows<ErrorRow>([
        { phone: 'left', title: 'Vấn đề', key: 'reason', render: (_, r) => <Tag title={r.reasonText}>{REASON_LABEL[r.reason] ?? r.reason}</Tag> },
        ...FIELDS.map((f) => ({ phone: ['wide', COLUMN_TITLE[f]] as ['wide', string], title: COLUMN_TITLE[f], key: f, render: (_: unknown, r: ErrorRow) => cell(f, r) })),
        { phone: 'right', title: '', key: 'act', align: 'right' as const, render: (_, r) => actions(r) },
      ])}
    />
  );
}
