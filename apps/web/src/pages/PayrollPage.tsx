// Bảng lương: one month, one line per person. Days off and late times come from the attendance; the rest is typed or read from a file.
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Alert, App, Button, DatePicker, Empty, Grid, Input, Select, Table } from 'antd';
import { DownloadOutlined, EditOutlined, PrinterOutlined, SearchOutlined, SettingOutlined, UploadOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { api } from '../api';
import { useAttendanceVersion } from '../attendance';
import { useMe } from '../auth/auth';
import { monthLabel, vnNumber } from '../dashboard/month';
import { Page, PageHead } from '../look/Look';
import { FrameBody } from '../look/Waiting';
import { BranchFund } from '../payroll/BranchFund';
import { NextStep } from '../payroll/NextStep';
import { closeMonth, loadBook, manyOff, nextOf, offNotes, overtimeOf, type PayBook, type PayRow, paySheets, reopenMonth, ruleText, totalsOf, vnd } from '../payroll/pay';
import { printSlips } from '../payroll/slip';
import { addressOf, fold, foldSearch } from '../text';
import '../payroll/payroll.css';

const PayPanel = lazy(() => import('../payroll/PayPanel').then((m) => ({ default: m.PayPanel })));
const PayImport = lazy(() => import('../payroll/PayImport').then((m) => ({ default: m.PayImport })));
const PayQuick = lazy(() => import('../payroll/PayQuick').then((m) => ({ default: m.PayQuick })));
const PayChoice = lazy(() => import('../payroll/PayChoice').then((m) => ({ default: m.PayChoice })));
const RuleForm = lazy(() => import('../payroll/RuleForm').then((m) => ({ default: m.RuleForm })));

type Branch = { id: number; code: string; name: string };
const count = (n: number | null | undefined) => (n ? vnNumber(n) : '');
const overtimeText = (r: PayRow) => (overtimeOf(r) > 0 ? `${overtimeOf(r).toLocaleString('vi-VN')} ngày` : '');
/** A typed 0 is shown: somebody said so. */
const offText = (r: PayRow) => (r.line?.off === 0 ? '0' : count(r.pay?.off));

export function PayrollPage() {
  const { message, modal } = App.useApp();
  const me = useMe();
  const screen = Grid.useBreakpoint();
  const [month, setMonth] = useState<string | null>(null);
  const [branchId, setBranchId] = useState(0);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [book, setBook] = useState<PayBook | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [form, setForm] = useState<'file' | 'quick' | 'rule' | 'extra' | 'full' | null>(null);
  const [busy, setBusy] = useState<'excel' | 'close' | null>(null);
  const [again, setAgain] = useState(0);
  const version = useAttendanceVersion(); // a day was changed in somebody's list

  useEffect(() => void api<Branch[]>('/branches').then(setBranches, () => undefined), []); // without it the whole company still shows
  useEffect(() => {
    // The newest month with attendance.
    api<{ lastDate: string } | null>('/dashboard/meta').then((m) => setMonth((now) => now ?? (m?.lastDate ?? dayjs().format('YYYY-MM-DD')).slice(0, 7)), (e: Error) => setErr(e.message));
  }, []);
  useEffect(() => {
    if (!month) return;
    let stale = false;
    setErr(null);
    loadBook(month).then((b) => !stale && setBook(b), (e: Error) => !stale && (setBook(null), setErr(e.message)));
    return () => {
      stale = true;
    };
  }, [month, again, version]);
  const reload = useCallback(() => setAgain((n) => n + 1), []);

  const branch = branches.find((b) => b.id === branchId);
  const here = (book?.rows ?? []).filter((r) => !branchId || r.branchId === branchId);
  const words = fold(find);
  // People with pay first: the others only wait for theirs.
  const shown = here.filter((r) => fold(`${r.code} ${r.name}`).includes(words)).sort((a, b) => Number(!a.pay) - Number(!b.pay));
  const totals = totalsOf(here);
  const row = book?.rows.find((r) => r.staffId === open);

  async function excel() {
    setBusy('excel');
    try {
      const { toXlsx, download } = await import('../sales/xlsx');
      download(`bang-luong-${book!.month}${branch ? `-${branch.code}` : ''}.xlsx`, toXlsx(paySheets(book!, here, branch ? `${branch.code} ${branch.name}` : 'tất cả chi nhánh')));
      message.success('Đã tải file Excel.');
    } catch (e) {
      message.error(`Chưa xuất được: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }
  /** One page for each person of the chosen branch. */
  function slips() {
    const ready = here.filter((r) => r.pay && r.pay.net !== null);
    const wait = totals.people - ready.length;
    const why = [totals.noFine && 'chưa có mức phạt đi trễ', totals.unknown && 'chưa có ngày công'].filter(Boolean).join(' hoặc ');
    if (!ready.length) return void modal.warning({ title: 'Chưa in được', content: `Chưa tính xong lương của ai ở đây vì ${why}.`, okText: 'Đã hiểu' });
    modal.confirm({
      title: `In ${ready.length} phiếu lương?`,
      content: (
        <>
          <p>{branch ? `${branch.code} – ${addressOf(branch.name)}` : 'Tất cả chi nhánh. Muốn in một chi nhánh thì chọn chi nhánh trước'}. Mỗi người một trang A5.</p>
          {wait > 0 && <p>{wait} người chưa có phiếu vì {why}.</p>}
          {!book!.closed && <p>Tháng này chưa chốt nên số có thể còn đổi.</p>}
        </>
      ),
      okText: 'In',
      cancelText: 'Để sau',
      onOk: () => printSlips(ready, book!.month, book!.rule, branch?.code ?? 'tất cả'),
    });
  }
  async function run(what: () => Promise<unknown>, done: string) {
    setBusy('close');
    try {
      await what();
      message.success(done);
      reload();
    } catch (e) {
      modal.warning({ title: 'Chưa làm được', content: (e as Error).message, okText: 'Đã hiểu' });
    } finally {
      setBusy(null);
    }
  }
  function close() {
    const all = totalsOf(book!.rows);
    const without = book!.rows.length - all.people;
    const noData = book!.rows.filter((r) => r.pay && r.attendance?.noData).length;
    const extra = manyOff(book!).filter((r) => !r.line.noExtra).length;
    const below = book!.rows.filter((r) => (r.pay?.net ?? 0) < 0);
    modal.confirm({
      title: `Chốt lương tháng ${monthLabel(book!.month)}?`,
      content: (
        <>
          <p>{all.people} người, tất cả chi nhánh, tổng thực nhận {vnd(all.net)} đ.</p>
          <p>Sau khi chốt, sửa chấm công không làm đổi lương tháng này nữa. Chủ công ty có thể mở lại.</p>
          {below.length > 0 && <p><b>{below.length} người có thực nhận âm:</b> {below.slice(0, 3).map((r) => r.name).join(', ')}{below.length > 3 && ` và ${below.length - 3} người khác`}. Nên xem lại trước khi chốt.</p>}
          {extra > 0 && <p>{extra} người nghỉ hơn {vnNumber(book!.rule.freeOff)} ngày bị trừ thêm.</p>}
          {without > 0 && <p>{without} người chưa có lương sẽ không nằm trong bảng.</p>}
          {(noData > 0 || book!.emptyDays.length > 0) && <p>Còn ngày chưa nhập chấm công. Những ngày đó được tính như đi làm đủ.</p>}
        </>
      ),
      okText: 'Chốt lương',
      cancelText: 'Để sau',
      onOk: () => run(() => closeMonth(book!.month), `Đã chốt lương tháng ${monthLabel(book!.month)}.`),
    });
  }

  return (
    <Page ready={book !== null}>
      <PageHead
        title="Bảng lương"
        actions={
          <>
            <DatePicker aria-label="Tháng lương" prefix="Tháng" picker="month" allowClear={false} format="MM/YYYY" value={month ? dayjs(`${month}-01`) : null} onChange={(d: Dayjs | null) => { if (d) { setBook(null); setMonth(d.format('YYYY-MM')); } }} style={{ height: 44, width: 170 }} />
            <Select aria-label="Chi nhánh" showSearch={foldSearch} value={branchId} onChange={setBranchId} style={{ width: 290, maxWidth: '100%', height: 44 }} options={[{ value: 0, label: 'Tất cả chi nhánh' }, ...branches.map((b) => ({ value: b.id, label: `${b.code} – ${addressOf(b.name)}` }))]} />
          </>
        }
      >
        {book ? ruleText(book.rule, !nextOf(book).todo.some((t) => t.key === 'fine')) : 'Ngày nghỉ và số lần trễ lấy từ chấm công.'}
      </PageHead>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}
      {!book && !err && <FrameBody kind="payroll" />}
      {book && (
        <>
          {here.length > 0 && (
            <NextStep
              book={book}
              busy={busy === 'close'}
              on={{
                file: () => setForm('file'), quick: () => setForm('quick'), rule: () => setForm('rule'), extra: () => setForm('extra'), full: () => setForm('full'), person: setOpen, close,
                reopen: me.role === 'owner' ? () => modal.confirm({ title: `Mở lại lương tháng ${monthLabel(book.month)}?`, content: 'Số sẽ được tính lại theo chấm công hiện tại, nên có thể khác số đã chốt.', okText: 'Mở lại', cancelText: 'Không', onOk: () => run(() => reopenMonth(book.month), 'Đã mở lại.') }) : null,
              }}
            />
          )}
          <div className="hg-filters" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <Input aria-label="Tìm nhân viên" prefix={<SearchOutlined />} placeholder="Tìm tên hoặc mã" allowClear value={find} onChange={(e) => setFind(e.target.value)} style={{ flex: '1 1 260px', maxWidth: 360, height: 44 }} />
            {totals.people > 0 && (
              <>
                {!book.closed && <Button icon={<EditOutlined />} onClick={() => setForm('quick')} style={{ height: 44 }}>Tạm ứng, thưởng</Button>}
                {!book.closed && <Button icon={<UploadOutlined />} onClick={() => setForm('file')} style={{ height: 44 }}>Nhập từ file</Button>}
                <Button icon={<DownloadOutlined />} loading={busy === 'excel'} onClick={() => void excel()} style={{ height: 44 }}>Xuất Excel</Button>
                <Button icon={<PrinterOutlined />} onClick={slips} style={{ height: 44 }}>In phiếu lương</Button>
              </>
            )}
            {!book.closed && <Button icon={<SettingOutlined />} onClick={() => setForm('rule')} style={{ height: 44 }}>Cách tính lương</Button>}
          </div>
          <BranchFund book={book} names={new Map(branches.map((b) => [b.id, b.name]))} chosen={branchId} onChoose={setBranchId} />
          <section className="hg-card">
            {totals.people > 0 && (
              <div className="hg-sum" style={{ paddingBottom: 10 }}>
                <span>{totals.people} người có lương</span>
                <span className="o">Tạm ứng <b className="hg-n">{vnd(totals.advance)} đ</b></span>
                <span>Tổng thực nhận{totals.noFine > 0 && ' (chưa trừ phạt trễ)'} <b className="hg-n">{vnd(totals.net)} đ</b></span>
              </div>
            )}
            <Table<PayRow>
              size="small"
              rowKey="staffId"
              onRow={(r) => ({ onClick: () => { if (!window.getSelection()?.toString()) setOpen(r.staffId); }, style: { cursor: 'pointer' } })} // marking a number to copy it is not a press
              dataSource={shown}
              locale={{ emptyText: <Empty description={find ? 'Không tìm thấy ai.' : 'Không có nhân viên nào trong tháng này.'} /> }}
              pagination={{ defaultPageSize: 50, hideOnSinglePage: true, showSizeChanger: false, showTotal: (t) => `${t} người` }}
              columns={[
                {
                  title: 'Nhân viên',
                  key: 'who',
                  sorter: (a, b) => fold(a.name).localeCompare(fold(b.name)),
                  render: (_, r) => (
                    <>
                      <button type="button" className="hg-b hg-name" style={{ minHeight: 44 }} onClick={() => setOpen(r.staffId)} title="Xem và sửa lương">{r.name}</button>
                      <div className="hg-lb">{[r.code, r.line?.title, branchId ? null : r.branch].filter(Boolean).join(' · ')}</div>
                      {r.pay && <Hidden r={r} money={screen.md === false} days={screen.lg === false} rule={book.rule} />}
                    </>
                  ),
                },
                { title: 'Lương đủ tháng', key: 'total', align: 'right', responsive: ['md'], sorter: (a, b) => (a.pay?.total ?? -1) - (b.pay?.total ?? -1), render: (_, r) => r.pay && vnd(r.pay.total) },
                { title: 'Nghỉ', key: 'off', align: 'right', responsive: ['lg'], sorter: (a, b) => (a.pay?.off ?? -1) - (b.pay?.off ?? -1), render: (_, r) => <>{offText(r)}{offNotes(r, book.rule).map((t) => <div key={t} className="hg-lb">{t}</div>)}</> },
                ...(book.rows.some((r) => overtimeOf(r) > 0) ? [{ title: 'Làm thêm', key: 'overtime', align: 'right' as const, responsive: ['lg' as const], sorter: (a: PayRow, b: PayRow) => overtimeOf(a) - overtimeOf(b), render: (_: unknown, r: PayRow) => overtimeText(r) }] : []),
                { title: 'Trễ', key: 'late', align: 'right', responsive: ['lg'], sorter: (a, b) => (a.pay?.late ?? -1) - (b.pay?.late ?? -1), render: (_, r) => count(r.pay?.late) },
                { title: 'Tạm ứng', key: 'advance', align: 'right', responsive: ['md'], render: (_, r) => (r.line?.advance ? vnd(r.line.advance) : '') },
                {
                  title: 'Thực nhận',
                  key: 'net',
                  align: 'right',
                  sorter: (a, b) => (a.pay?.beforeFine ?? -1e12) - (b.pay?.beforeFine ?? -1e12),
                  render: (_, r) => {
                    if (!r.pay) return <span className="hg-lb">chưa có lương</span>;
                    if (r.pay.beforeFine === null) return <span className="hg-lb">chưa có chấm công</span>;
                    const n = r.pay.net ?? r.pay.beforeFine;
                    return <b style={n < 0 ? { color: 'var(--down)' } : undefined}>{vnd(n)}</b>;
                  },
                },
              ]}
            />
          </section>
        </>
      )}
      <Suspense fallback={null}>
        {book && row && <PayPanel key={row.staffId} row={row} book={book} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); reload(); }} />}
        {book && form === 'quick' && <PayQuick rows={here} where={branch ? `${branch.code} – ${addressOf(branch.name)}` : 'Tất cả chi nhánh'} book={book} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
        {book && (form === 'extra' || form === 'full') && <PayChoice kind={form} book={book} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
        {book && form === 'rule' && <RuleForm book={book} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
        {book && form === 'file' && <PayImport month={book.month} onClose={() => setForm(null)} onSaved={(m) => { setForm(null); if (m === month) reload(); else { setBook(null); setMonth(m); } }} />}
      </Suspense>
    </Page>
  );
}

/** The columns a narrow screen has no room for, in words under the name. */
function Hidden({ r, money, days, rule }: { r: PayRow; money: boolean; days: boolean; rule: PayBook['rule'] }) {
  const { pay, line } = r;
  const parts = [
    money && `Lương đủ tháng ${vnd(pay!.total)}`,
    money && !!line?.advance && `Tạm ứng ${vnd(line.advance)}`,
    days && [offText(r) && `Nghỉ ${offText(r)}`, ...offNotes(r, rule)].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()),
    days && overtimeOf(r) > 0 && `Làm thêm ${overtimeText(r)}`,
    days && !!pay!.late && `Trễ ${vnNumber(pay!.late)}`,
  ].filter(Boolean);
  return parts.length > 0 && <div className="hg-lb">{parts.join(' · ')}</div>;
}
