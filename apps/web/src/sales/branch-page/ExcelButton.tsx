import { useState } from 'react';
import { DownloadOutlined } from '@ant-design/icons';
import { App, Button } from 'antd';
import { type BranchMonthData, loadAllBills, type MonthsData, type Span } from '../branch';
import type { SalesBranch } from '../sales';

/** Everything of the month or the days shown, in one file: days, months, hóa đơn and their items. */
export function ExcelButton({ branch, data, months }: { branch: SalesBranch; data: BranchMonthData; months: MonthsData | null }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const span: Span = data.month ?? [data.from!, data.to!];
  const save = async () => {
    setBusy(true);
    try {
      const [{ toXlsx, download }, { branchSheets }, bills] = await Promise.all([import('../xlsx'), import('../branchFile'), loadAllBills(branch.code, span)]);
      download(`${branch.code}-${typeof span === 'string' ? span : span.join('_')}.xlsx`, toXlsx(branchSheets(branch, data, months!.months, bills)));
      message.success('Đã tải file Excel.');
    } catch (e) {
      message.error(`Chưa xuất được: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button icon={<DownloadOutlined />} loading={busy} disabled={!months} onClick={() => void save()}>
      Xuất Excel
    </Button>
  );
}
