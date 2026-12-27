// "Nhập từ file": the pay table the company already has. Choose the file, look it over, save. The file itself is not kept.
import { useEffect, useRef, useState } from 'react';
import { Alert, App, Button, Checkbox, DatePicker, Input, Radio, Select, Space, Table, Upload } from 'antd';
import { CloudUploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { type Branch, createStaff, loadBranches } from '../catalog/catalog';
import { monthLabel } from '../dashboard/month';
import { useAskBeforeLeaving } from '../leave';
import { GhostRows } from '../look/Waiting';
import { addressOf, foldSearch } from '../text';
import { guessBranch } from '../upload/month';
import { PasteLink } from '../upload/PasteLink';
import { changesOf, differs, type FileRow, linesOf, loadBook, type PayBook, payOf, type PayPreview, previewFile, saveLines, vnd } from './pay';
import { PayWindow } from './PayWindow';

type New = { name: string; branchId: number | null };
/** `changes`: against what is saved for this month. null = nothing is saved yet. */
type Shown = FileRow & { net: number | null; changes: string[] | null };

export function PayImport({ month: pageMonth, onClose, onSaved }: { month: string; onClose: () => void; onSaved: (month: string) => void }) {
  const { message } = App.useApp();
  const [file, setFile] = useState<File | null>(null);
  const [p, setP] = useState<PayPreview | null>(null);
  const [month, setMonth] = useState(pageMonth);
  const [book, setBook] = useState<PayBook | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [byFile, setByFile] = useState(false);
  const [addNew, setAddNew] = useState(false);
  const [people, setPeople] = useState<Record<string, New>>({}); // by code, only the ones not in the staff list
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const added = useRef(new Map<string, number>()); // code → id: made by a save that failed later, so not again
  const ask = useAskBeforeLeaving(!!p?.sheet && !busy, 'Bảng lương này chưa được lưu.');

  useEffect(() => void loadBranches().then(setBranches, () => undefined), []); // only needed for new people
  useEffect(() => {
    if (!p?.sheet) return;
    let stale = false;
    setBook(null);
    loadBook(month).then((b) => !stale && setBook(b), (e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, [p, month]);

  async function read(f: File, sheet?: string) {
    setBusy(true);
    setErr(null);
    setFile(f);
    try {
      const got = await previewFile(f, sheet);
      setP(got);
      if (got.month) setMonth(got.month);
      setPeople({});
    } catch (e) {
      setP(null);
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const unknown = p?.rows.filter((r) => r.staffId === null) ?? [];
  const known = (p?.rows ?? []).filter((r): r is FileRow & { staffId: number } => r.staffId !== null);
  const newOf = (r: FileRow): New => people[r.code] ?? { name: r.name ?? '', branchId: r.branchId ?? guessBranch(r.branch, branches) };
  const edit = (r: FileRow, change: Partial<New>) => setPeople((all) => ({ ...all, [r.code]: { ...newOf(r), ...change } }));
  const noBranch = addNew ? unknown.filter((r) => newOf(r).branchId === null).length : 0;
  const other = book ? differs(p?.rows ?? [], book) : 0;
  const rows: Shown[] = (p?.rows ?? []).map((r) => {
    if (!book) return { ...r, net: null, changes: null };
    const [{ staffId, ...line }] = linesOf([{ ...r, staffId: r.staffId ?? -1 }], book, byFile, p?.absent);
    const now = book.rows.find((b) => b.staffId === staffId);
    const pay = payOf(line, staffId, book);
    return { ...r, line, net: pay.net ?? pay.beforeFine, changes: now?.line && !now.copiedFrom ? changesOf(now.line, line) : null };
  });
  const same = new Set(rows.filter((r) => r.changes?.length === 0).map((r) => r.code));
  const changed = rows.filter((r) => r.changes?.length).length;
  const count = known.filter((r) => !same.has(r.code)).length + (addNew ? unknown.length : 0);
  // Who changes comes first, who stays the same last.
  const rank = (r: Shown) => (r.changes === null ? 1 : r.changes.length ? 0 : 2);
  rows.sort((a, b) => rank(a) - rank(b));

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const all = known.filter((r) => !same.has(r.code));
      if (addNew) {
        for (const r of unknown) {
          const n = newOf(r);
          let staffId = added.current.get(r.code);
          if (!staffId) {
            // From the 1st of this month: earlier months do not get a person who is "vắng" every day.
            staffId = (await createStaff({ code: r.code, name: n.name.trim() || r.code, branchId: n.branchId!, startDate: `${month}-01`, endDate: null })).id;
            added.current.set(r.code, staffId);
          }
          all.push({ ...r, staffId });
        }
      }
      await saveLines(month, linesOf(all, book!, byFile, p!.absent));
      void message.success(`Đã lưu lương tháng ${monthLabel(month)} của ${all.length} người.`);
      onSaved(month);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <PayWindow
      tall={!!p?.sheet}
      width={900}
      err={err}
      busy={busy}
      title="Nhập bảng lương từ file"
      onClose={() => ask(onClose)}
      footer={p?.sheet && (
        <>
          <Button size="large" disabled={busy} onClick={() => ask(() => { setP(null); setErr(null); })}>Chọn file khác</Button>
          <Button size="large" type="primary" loading={busy} disabled={!book || !!book.closed || count === 0 || noBranch > 0} onClick={() => void save()}>{count ? `Lưu lương ${count} người` : 'Lưu'}</Button>
        </>
      )}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {!p && (
          <div>
            <Upload.Dragger accept=".xlsx" maxCount={1} showUploadList={false} disabled={busy} beforeUpload={(f) => { void read(f); return false; }}>
              <p className="ant-upload-drag-icon"><CloudUploadOutlined /></p>
              <p className="ant-upload-text">{busy ? 'Đang đọc file…' : 'Bấm để chọn file bảng lương, hoặc kéo file vào đây'}</p>
              <p className="ant-upload-hint">File Excel (.xlsx) có cột “Mã NV” và “Lương cơ bản”. Chưa lưu gì cả, bạn xem lại trước.</p>
            </Upload.Dragger>
            <PasteLink disabled={busy} onFile={(f) => void read(f)} />
          </div>
        )}
        {p && !p.sheet && (
          <section>
            <p style={{ marginBottom: 10 }}>File có nhiều bảng lương. Chọn một bảng:</p>
            <Space wrap>{p.sheets.map((s) => <Button key={s} size="large" disabled={busy} onClick={() => void read(file!, s)}>{s}</Button>)}</Space>
          </section>
        )}
        {p?.sheet && (
          <>
            <div>
              <label htmlFor="pay-month" style={{ display: 'block', marginBottom: 4 }}>Lưu vào tháng</label>
              <DatePicker id="pay-month" size="large" picker="month" allowClear={false} format="MM/YYYY" disabled={busy} value={dayjs(`${month}-01`)} onChange={(d) => d && setMonth(d.format('YYYY-MM'))} style={{ width: 170 }} />
              {book?.closed && <Alert type="error" showIcon style={{ marginTop: 12 }} title={`Lương tháng ${monthLabel(month)} đã chốt nên không nhập được.`} />}
              {!book?.closed && changed > 0 && <Alert type="warning" showIcon style={{ marginTop: 12 }} title={`${changed} người khác với số đang lưu`} description={`Họ nằm đầu bảng, có ghi số cũ → số mới. Bấm Lưu sẽ dùng số trong file.${same.size ? ` ${same.size} người còn lại giống nhau, không đổi.` : ''}`} />}
              {!book?.closed && count === 0 && same.size > 0 && <Alert type="success" showIcon style={{ marginTop: 12 }} title="File giống số đang lưu, không cần lưu lại." />}
            </div>
            {(p.problems.length > 0 || p.missing.length > 0) && (
              <Alert
                type="warning"
                showIcon
                title="File có chỗ cần xem lại"
                description={<ul style={{ margin: 0, paddingInlineStart: 18 }}>
                  {p.missing.length > 0 && <li>Không thấy cột {p.missing.join(', ')}. Người đã có lương thì giữ số đang có, người mới tính là 0.</li>}
                  {p.problems.map((t) => <li key={t}>{t}</li>)}
                </ul>}
              />
            )}
            {!book && !err && <GhostRows n={6} />}
            {book && other > 0 && (
              <section>
                <p style={{ marginBottom: 6 }}>{other} người có ngày nghỉ hoặc số lần trễ trong file khác với chấm công. Tính theo bên nào?</p>
                <Radio.Group disabled={busy} value={byFile} onChange={(e) => setByFile(e.target.value as boolean)} style={{ display: 'flex', flexWrap: 'wrap', gap: '0 20px' }}>
                  <Radio value={false} style={{ minHeight: 44, alignItems: 'center' }}>Theo chấm công trong app</Radio>
                  <Radio value style={{ minHeight: 44, alignItems: 'center' }}>Theo file</Radio>
                </Radio.Group>
              </section>
            )}
            {book && unknown.length > 0 && (
              <section className="hg-card">
                <p style={{ margin: 0 }}><b>{unknown.length} người chưa có trong danh sách nhân sự.</b> Nếu không thêm, lương của họ không được lưu.</p>
                <Checkbox style={{ minHeight: 44, alignItems: 'center' }} disabled={busy} checked={addNew} onChange={(e) => setAddNew(e.target.checked)}>Thêm {unknown.length} người này vào danh sách</Checkbox>
                {addNew && (
                  <>
                    <p className="hg-lb" style={{ marginBottom: 12 }}>Không có tên thì tạm dùng mã. Khi chưa có chấm công, trang Chấm công sẽ ghi họ “Vắng” từ ngày 01/{monthLabel(month)}.</p>
                    {unknown.map((r) => {
                      const n = newOf(r);
                      return (
                        <div key={r.code} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                          <b style={{ width: 70 }}>{r.code}</b>
                          <Input aria-label={`Họ tên của ${r.code}`} size="large" placeholder="Họ tên" maxLength={100} disabled={busy} style={{ flex: '1 1 180px' }} value={n.name} onChange={(e) => edit(r, { name: e.target.value })} />
                          <Select aria-label={`Chi nhánh của ${r.code}`} size="large" showSearch={foldSearch} placeholder="Chọn chi nhánh" status={n.branchId === null ? 'warning' : undefined} disabled={busy} style={{ flex: '1 1 220px' }} value={n.branchId ?? undefined} onChange={(v: number) => edit(r, { branchId: v })} options={branches.map((b) => ({ value: b.id, label: `${b.code} – ${addressOf(b.name)}` }))} />
                        </div>
                      );
                    })}
                  </>
                )}
              </section>
            )}
            {book && (
              <p style={{ margin: 0 }}>
                File có <b>{rows.length} người</b>, tổng thực nhận <b className="hg-n">{vnd(rows.reduce((a, r) => a + (r.net ?? 0), 0))} đ</b>{book.rule.lateFine === null && ', chưa trừ phạt đi trễ'}. Chưa lưu gì cho tới khi bấm Lưu.
              </p>
            )}
            {book && (
              <Table<Shown>
                size="small"
                rowKey="code"
                dataSource={rows}
                pagination={{ defaultPageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
                columns={[
                  { title: 'Nhân viên', key: 'who', render: (_, r) => {
                    const known = book.rows.find((b) => b.staffId === r.staffId);
                    return <>{known?.name ?? r.name ?? r.code}<div className="hg-lb">{[known || r.name ? r.code : null, r.line.title, r.branch].filter(Boolean).join(' · ')}</div>{r.staffId === null && <div className="hg-lb" style={{ color: 'var(--acc)' }}>Chưa có trong danh sách</div>}{r.changes?.map((c) => <div key={c} className="hg-lb" style={{ color: 'var(--acc)' }}>{c}</div>)}</>;
                  } },
                  { title: 'Lương đủ tháng', key: 'total', align: 'right', responsive: ['md'], render: (_, r) => vnd(payOf(r.line, -1, book).total) },
                  { title: 'Tạm ứng', key: 'advance', align: 'right', responsive: ['md'], render: (_, r) => (r.line.advance ? vnd(r.line.advance) : '') },
                  { title: 'Thực nhận', key: 'net', align: 'right', render: (_, r) => (r.net === null ? <span className="hg-lb">chưa có chấm công</span> : <b>{vnd(r.net)}</b>) },
                ]}
              />
            )}
          </>
        )}
      </div>
    </PayWindow>
  );
}
