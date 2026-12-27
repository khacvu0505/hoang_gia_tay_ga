// Bảng lương: one month. What is left to pay on top, then the branches with their people. Days off and late times come from the attendance; the rest is typed or read from a file.
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, App, DatePicker, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { api } from '../api';
import { useAttendanceVersion } from '../attendance';
import { useMe } from '../auth/auth';
import { monthLabel } from '../dashboard/month';
import { Page, PageHead } from '../look/Look';
import { FrameBody } from '../look/Waiting';
import { closingQuestion } from '../payroll/closing';
import { closeMonth, loadBook, type PayBook, type PayRow, reopenMonth } from '../payroll/pay';
import { PayActions } from '../payroll/PayActions';
import { countText, PayTable } from '../payroll/PayTable';
import { PayTop } from '../payroll/PayTop';
import { ALL, type Branch, scopesOf } from '../payroll/scope';
import { sumOf } from '../payroll/sums';
import { addressOf, foldSearch } from '../text';
import '../payroll/payroll.css';

const PayPanel = lazy(() => import('../payroll/PayPanel').then((m) => ({ default: m.PayPanel })));
const PayImport = lazy(() => import('../payroll/PayImport').then((m) => ({ default: m.PayImport })));
const PayQuick = lazy(() => import('../payroll/PayQuick').then((m) => ({ default: m.PayQuick })));
const PayChoice = lazy(() => import('../payroll/PayChoice').then((m) => ({ default: m.PayChoice })));
const RuleForm = lazy(() => import('../payroll/RuleForm').then((m) => ({ default: m.RuleForm })));

export function PayrollPage() {
  const { message, modal } = App.useApp();
  const me = useMe();
  const [month, setMonth] = useState<string | null>(null);
  const [chosen, setChosen] = useState(ALL.value);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [book, setBook] = useState<PayBook | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [form, setForm] = useState<'file' | 'quick' | 'rule' | 'extra' | 'full' | null>(null);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(0);
  const version = useAttendanceVersion(); // a day was changed in somebody's list

  useEffect(() => void api<Branch[]>('/branches').then(setBranches, () => undefined), []); // without it the whole company still shows, with the codes of the branches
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

  const scopes = useMemo(() => scopesOf(branches), [branches]);
  const scope = scopes.find((s) => s.value === chosen) ?? ALL;
  const streets = useMemo(() => new Map(branches.map((b) => [b.id, addressOf(b.name)])), [branches]);
  const street = useCallback((r: PayRow) => streets.get(r.branchId) ?? r.branch, [streets]);
  const here = (book?.rows ?? []).filter((r) => !scope.ids || scope.ids.has(r.branchId));
  const alone = scope.ids?.size === 1;
  const row = book?.rows.find((r) => r.staffId === open);
  const saved = () => { setForm(null); setOpen(null); reload(); };

  async function run(what: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await what();
      message.success(done);
      reload();
    } catch (e) {
      modal.warning({ title: 'Chưa làm được', content: (e as Error).message, okText: 'Đã hiểu' });
    } finally {
      setBusy(false);
    }
  }
  const close = (b: PayBook) => void modal.confirm({ ...closingQuestion(b), onOk: () => run(() => closeMonth(b.month), `Đã chốt lương tháng ${monthLabel(b.month)}.`) });
  const reopen = (b: PayBook) => void modal.confirm({
    title: `Mở lại lương tháng ${monthLabel(b.month)}?`, content: 'Số sẽ được tính lại theo chấm công hiện tại, nên có thể khác số đã chốt.', okText: 'Mở lại', cancelText: 'Không',
    onOk: () => run(() => reopenMonth(b.month), 'Đã mở lại.'),
  });

  return (
    <Page ready={book !== null}>
      <PageHead
        title="Bảng lương"
        actions={
          <>
            <DatePicker aria-label="Tháng lương" prefix="Tháng" picker="month" allowClear={false} format="MM/YYYY" value={month ? dayjs(`${month}-01`) : null} onChange={(d: Dayjs | null) => { if (d) { setBook(null); setMonth(d.format('YYYY-MM')); } }} style={{ height: 44, width: 170 }} />
            <Select aria-label="Chi nhánh" showSearch={foldSearch} value={scope.value} onChange={setChosen} style={{ width: 290, maxWidth: '100%', height: 44 }} options={scopes.map(({ value, label }) => ({ value, label }))} />
          </>
        }
      />
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}
      {!book && !err && <FrameBody kind="payroll" />}
      {book && (
        <>
          {book.rows.length > 0 && (
            <PayTop
              book={book}
              scope={scope}
              sums={sumOf(here)}
              busy={busy}
              on={{
                file: () => setForm('file'), quick: () => setForm('quick'), rule: () => setForm('rule'), extra: () => setForm('extra'), full: () => setForm('full'), person: setOpen,
                close: () => close(book), reopen: me.role === 'owner' ? () => reopen(book) : null,
              }}
            />
          )}
          <section className="hg-card hg-paycard">
            <div className="top">
              <h2 className="hg-h">{countText(here, alone)}</h2>
              <PayActions book={book} rows={here} scope={scope} find={find} onFind={setFind} onForm={setForm} />
            </div>
            <PayTable rows={here} book={book} find={find} street={street} alone={alone} onOpen={setOpen} />
          </section>
        </>
      )}
      <Suspense fallback={null}>
        {book && row && <PayPanel key={row.staffId} row={row} street={street(row)} book={book} onClose={() => setOpen(null)} onSaved={saved} />}
        {book && form === 'quick' && <PayQuick rows={here} where={scope.words} street={street} book={book} onClose={() => setForm(null)} onSaved={saved} />}
        {book && (form === 'extra' || form === 'full') && <PayChoice kind={form} street={street} book={book} onClose={() => setForm(null)} onSaved={saved} />}
        {book && form === 'rule' && <RuleForm book={book} onClose={() => setForm(null)} onSaved={saved} />}
        {book && form === 'file' && <PayImport month={book.month} onClose={() => setForm(null)} onSaved={(m) => { if (m === month) return saved(); setForm(null); setBook(null); setMonth(m); }} />}
      </Suspense>
    </Page>
  );
}
