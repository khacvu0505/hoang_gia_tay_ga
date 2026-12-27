// Search and buttons above the list. Used every month: beside the search. The rest is under "Thêm".
import { useState } from 'react';
import { App, Button, Dropdown, Input } from 'antd';
import { DownloadOutlined, DownOutlined, EditOutlined, PrinterOutlined, SearchOutlined, SettingOutlined, UploadOutlined } from '@ant-design/icons';
import { type PayBook, type PayRow, paySheets } from './pay';
import { usePhone } from './PayWindow';
import { ALL, type Scope } from './scope';
import { printSlips } from './slip';
import { sumOf } from './sums';

type Props = { book: PayBook; /** The people of `scope`. */ rows: PayRow[]; scope: Scope; find: string; onFind: (v: string) => void; onForm: (form: 'quick' | 'file' | 'rule') => void };
export function PayActions({ book, rows, scope, find, onFind, onForm }: Props) {
  const { message, modal } = App.useApp();
  const phone = usePhone();
  const [busy, setBusy] = useState(false);
  const sums = sumOf(rows);
  const paid = sums.people > 0;

  async function excel() {
    setBusy(true);
    try {
      const { toXlsx, download } = await import('../sales/xlsx');
      download(`bang-luong-${book.month}${scope.file && `-${scope.file}`}.xlsx`, toXlsx(paySheets(book, rows, scope.sheet)));
      message.success('Đã tải file Excel.');
    } catch (e) {
      message.error(`Chưa xuất được: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }
  /** One page for each person. */
  function slips() {
    const ready = rows.filter((r) => r.pay && r.pay.net !== null);
    const wait = sums.people - ready.length;
    const why = [sums.noFine && 'chưa có mức phạt đi trễ', sums.unknown && 'chưa có ngày công'].filter(Boolean).join(' hoặc ');
    if (!ready.length) return void modal.warning({ title: 'Chưa in được', content: `Chưa tính xong lương của ai ở đây vì ${why}.`, okText: 'Đã hiểu' });
    modal.confirm({
      title: `In ${ready.length} phiếu lương?`,
      content: (
        <>
          <p>{scope === ALL ? 'Tất cả chi nhánh. Muốn in một chi nhánh thì chọn chi nhánh trước' : scope.words}. Mỗi người một trang A5.</p>
          {wait > 0 && <p>{wait} người chưa có phiếu vì {why}.</p>}
          {!book.closed && <p>Tháng này chưa chốt nên số có thể còn đổi.</p>}
        </>
      ),
      okText: 'In',
      cancelText: 'Để sau',
      onOk: () => printSlips(ready, book.month, book.rule, scope.file || 'tất cả'),
    });
  }

  const more = [
    ...(paid && phone ? [{ key: 'excel', icon: <DownloadOutlined />, label: 'Xuất Excel', onClick: () => void excel() }] : []),
    ...(book.closed ? [] : [{ key: 'file', icon: <UploadOutlined />, label: 'Nhập từ file', onClick: () => onForm('file') }]),
    ...(paid ? [{ key: 'slips', icon: <PrinterOutlined />, label: 'In phiếu lương', onClick: slips }] : []),
    { key: 'rule', icon: <SettingOutlined />, label: 'Cách tính lương', onClick: () => onForm('rule') },
  ];
  return (
    <div className="acts">
      <Input aria-label="Tìm nhân viên" prefix={<SearchOutlined />} placeholder="Tìm tên hoặc mã" allowClear value={find} onChange={(e) => onFind(e.target.value)} />
      {paid && !book.closed && <Button icon={<EditOutlined />} onClick={() => onForm('quick')}>Tạm ứng, thưởng</Button>}
      {paid && !phone && <Button icon={<DownloadOutlined />} loading={busy} onClick={() => void excel()}>Xuất Excel</Button>}
      <Dropdown trigger={['click']} placement="bottomRight" classNames={{ root: 'hg-more' }} menu={{ items: more }}>
        <Button loading={phone && busy}>Thêm <DownOutlined /></Button>
      </Dropdown>
    </div>
  );
}
