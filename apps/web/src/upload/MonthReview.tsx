// A bảng công tháng before it is saved: only what a person has to answer, one total, one button. Guesses, the optional ticks and the grid are folded.
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Button, Checkbox, Collapse, DatePicker, Input, Select, Space, Table, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import { ApiError } from '../api';
import { fmt, isTempCode, loadBranches, loadStaff, type Branch, type Staff } from '../catalog/catalog';
import { go } from '../App';
import { useAskBeforeLeaving } from '../leave';
import { GhostRows } from '../look/Waiting';
import { addressOf, foldSearch } from '../text';
import { MonthCompare } from './MonthCompare';
import { askBranches, askPerson, branchIdOf, changeColor, clash, dateOffers, firstAnswers, isPlain, likely, listedAt, markKey, monthText, moveOffers, NEW, notInGrid, openQuestions, personOf, previewMonth, saveMonth, startAnswers, startChoices, totalOf, workText, type Answers, type Choice, type MonthChange, type MonthPreview, type MonthQuestion, type MonthResult, type MonthRow } from './month';

const LEAVE_OUT = -1; // a Select cannot hold null as a choice
const num = (n: number) => n.toLocaleString('vi-VN');
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

type Props = { file: File; first: MonthPreview; onBack: () => void; onSaved: (r: MonthResult, sheet: string) => void };

export function MonthReview({ file, first, onBack, onSaved }: Props) {
  const [p, setP] = useState(first);
  const [lists, setLists] = useState<{ staff: Staff[]; branches: Branch[] } | null>(null);
  const [a, setA] = useState<Answers>(() => firstAnswers(first));
  const [guessed, setGuessed] = useState<Record<string, number>>({});
  const [more, setMore] = useState<number[]>([]); // rows with every choice open, not only the likely one
  const [touched, setTouched] = useState(false); // something was answered by hand: do not lose it
  const askLeave = useAskBeforeLeaving(touched, 'Bảng công này chưa lưu. Các câu đã trả lời sẽ mất.');
  const [diff, setDiff] = useState<{ exists: boolean; changes: MonthChange[]; questions: MonthQuestion[]; /** The days changed while they were being looked at. */ again: boolean } | null>(null); // waits for a choice and a yes
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const today = vnToday();

  useEffect(() => {
    Promise.all([loadStaff(), loadBranches()])
      .then(([staff, branches]) => setLists({ staff, branches }))
      .catch((e: Error) => setErr(e.message));
  }, []);

  useEffect(() => {
    if (!lists) return;
    const start = startAnswers(p, lists.staff, lists.branches);
    setGuessed(start.guessed);
    setA(start.answers);
    setMore([]);
  }, [p, lists]);

  async function read(sheet?: string, month?: string) {
    setBusy(true);
    setErr(null);
    try {
      setP(await previewMonth(file, sheet, month));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(chosen?: Record<string, Choice>) {
    setBusy(true);
    setErr(null);
    try {
      onSaved(await saveMonth(file, p, a, chosen), p.sheet!);
    } catch (e) {
      if (e instanceof ApiError && e.body.reason === 'month_differs') {
        const questions = (e.body.questions ?? []) as MonthQuestion[];
        setDiff({ exists: e.body.exists === true, changes: (e.body.changes ?? []) as MonthChange[], questions, again: chosen !== undefined });
        setChoices((c) => startChoices(questions, c));
      }
      else setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const back = (
    <Button size="large" disabled={busy} onClick={() => askLeave(onBack)}>
      Chọn file khác
    </Button>
  );
  const problem = err && <Alert type="error" showIcon title={err} />;

  if (!p.sheet)
    return (
      <Shell title="File có nhiều bảng công. Bạn muốn nhập bảng nào?" file={file.name}>
        {problem}
        <Space wrap>{p.sheets.map((s) => <Button key={s} size="large" disabled={busy} onClick={() => void read(s)}>{s}</Button>)}</Space>
        <div>{back}</div>
      </Shell>
    );
  if (!p.month)
    return (
      <Shell title="Đây là bảng công của tháng nào?" file={file.name}>
        {problem}
        <DatePicker picker="month" size="large" format="MM/YYYY" placeholder="Chọn tháng" disabled={busy} onChange={(m: Dayjs | null) => m && void read(p.sheet!, m.format('YYYY-MM'))} />
        <div>{back}</div>
      </Shell>
    );
  if (!lists) return <Shell title={`Bảng công tháng ${monthText(p.month)}`} file={file.name}>{problem || <GhostRows />}<div>{back}</div></Shell>;

  const { staff, branches } = lists;
  const staffOptions = staff.map((s) => ({ value: s.id, label: `${s.code} – ${s.name} (${s.branch.code})` }));
  const branchOptions = branches.map((b) => ({ value: b.id, label: `${b.code} – ${addressOf(b.name)}` }));
  if (diff)
    return (
      <MonthCompare
        month={p.month} file={file.name} {...diff} branches={branchOptions} choices={choices} busy={busy} problem={problem}
        onChoose={(more) => { setTouched(true); setChoices((c) => ({ ...c, ...more })); }}
        onYes={() => void save(choices)}
        onBack={() => { setErr(null); setDiff(null); }}
      >
        <GridTable p={p} a={a} staff={staff} changes={diff.changes} />
      </MonthCompare>
    );
  const change = (f: (x: Answers) => Answers) => {
    setTouched(true);
    setA(f);
  };
  const without = (list: number[], row: number) => list.filter((r) => r !== row);
  const setPerson = (r: MonthRow, v: number | null) =>
    change((x) => ({ ...x, people: { ...x.people, [r.row]: v }, newPeople: { ...x.newPeople, [r.row]: x.newPeople[r.row] ?? { name: r.name ?? '', code: r.staffId === null ? (r.code ?? '').replace(/\s/g, '') : '' } }, moves: without(x.moves, r.row), starts: without(x.starts, r.row), ends: without(x.ends, r.row) }));
  const typeNew = (row: number, what: { name?: string; code?: string }) => change((x) => ({ ...x, newPeople: { ...x.newPeople, [row]: { ...x.newPeople[row], ...what } } }));
  const setBranch = (text: string, v: number | null | undefined) => change((x) => ({ ...x, branches: { ...x.branches, [markKey(text)]: v } }));
  const tick = (key: 'moves' | 'starts' | 'ends', row: number, on: boolean) => change((x) => ({ ...x, [key]: on ? [...x[key], row] : without(x[key], row) }));

  const marks = askBranches(p, a);
  const people = p.rows.filter((r) => askPerson(p, a, r));
  const offers = dateOffers(p, a, staff);
  const moves = moveOffers(p, a, staff);
  const others = notInGrid(p, a, staff);
  const left = openQuestions(p, a);
  const twice = clash(p, a);
  const nameOf = (id: number) => staff.find((s) => s.id === id);
  const codes = [...new Set(p.rows.map((r) => branchIdOf(p, a, r.branch)))].map((id) => branches.find((b) => b.id === id)?.code).filter((c) => c !== undefined).sort();
  const ahead = p.rows.some((r) => r.marks.some((m, i) => m !== '' && m !== 'NV' && dayOf(p.month!, i) > today));

  // A guess is one line to look over; a text the app does not know stays a question.
  const sure = marks.filter((t) => markKey(t.text) in guessed && a.branches[markKey(t.text)] != null);
  const unsure = marks.filter((t) => !sure.includes(t));
  const codeOf = (id: number | null | undefined) => branches.find((b) => b.id === id)?.code ?? '';
  const branchLine = (t: (typeof marks)[number]) => {
    const v = a.branches[markKey(t.text)];
    return (
      <Line key={t.text} open={v === undefined || (t.own && v === null)} what={<b>{t.text || '(để trống)'}</b>} about={t.cells ? `${num(t.cells)} ngày` : undefined}>
        <Select showSearch={foldSearch} style={{ width: 340, maxWidth: '100%' }} placeholder="Chọn chi nhánh" value={v === null ? LEAVE_OUT : v} onChange={(x: number) => setBranch(t.text, x === LEAVE_OUT ? null : x)} options={t.own ? branchOptions : [...branchOptions, { value: LEAVE_OUT, label: 'Không phải chi nhánh, bỏ các ngày này' }]} />
      </Line>
    );
  };
  const personLine = (r: MonthRow) => {
    const v = a.people[r.row];
    const guess = r.staffId === null ? undefined : nameOf(r.staffId);
    const at = codeOf(listedAt(p, a, r));
    const maybe = v === undefined || v === NEW ? likely(p, a, r, staff, branches).filter((s) => s.id !== guess?.id) : [];
    const chosen = v ? nameOf(v) : undefined;
    const all = more.includes(r.row);
    return (
      <Line
        key={r.row}
        open={personOf(p, a, r) === undefined}
        what={<b>{[r.code ?? 'Chưa có mã', r.name].filter(Boolean).join(' – ')}</b>}
        about={(r.code ? [r.branch] : [r.branch, daysText(r, p.month!), r.note, `dòng ${r.row} trong Excel`]).filter(Boolean).join(' · ')}
        warn={guess && v === undefined ? `Mã này đang là ${guess.name} ở ${at || 'chi nhánh khác'}. Có đúng người này không (ví dụ tới hỗ trợ)?` : maybe.length ? (v === NEW && a.newPeople[r.row].name.trim() ? 'Trong danh sách đã có người tên này. Nếu là cùng một người thì bấm chọn, đừng thêm mới.' : 'Có phải người đã được thêm trước đây không?') : chosen && isTempCode(chosen.code) && r.code ? `Mã tạm ${chosen.code} sẽ đổi thành ${r.code}.` : undefined}
      >
        {guess && v === undefined && <Button onClick={() => setPerson(r, guess.id)}>Đúng, là {guess.name}</Button>}
        {maybe.map((s) => <Button key={s.id} onClick={() => setPerson(r, s.id)}>Là {s.name} ({s.code})</Button>)}
        {v === undefined && <Button onClick={() => setPerson(r, NEW)}>Người mới</Button>}
        {v === NEW && <Input aria-label={`Họ tên, dòng ${r.row}`} placeholder="Họ tên" maxLength={120} style={{ width: 240 }} value={a.newPeople[r.row].name} onChange={(e) => typeNew(r.row, { name: e.target.value })} />}
        {v === NEW && (all || !r.code) && <Input aria-label={`Mã nhân viên, dòng ${r.row}`} placeholder="Mã (nếu có)" maxLength={30} style={{ width: 130 }} value={a.newPeople[r.row].code} onChange={(e) => typeNew(r.row, { code: e.target.value.replace(/\s/g, '') })} />}
        {!all && chosen && <span style={{ alignSelf: 'center' }}>{chosen.code} – {chosen.name}</span>}
        {!all && v === null && <span style={{ alignSelf: 'center' }}>Không nhập dòng này</span>}
        {all ? (
          <Select aria-label={`Người của dòng ${r.row}`} showSearch={foldSearch} style={{ width: 340, maxWidth: '100%' }} placeholder="Chọn người đã có trong danh sách" value={v === null ? LEAVE_OUT : v} onChange={(x: number) => setPerson(r, x === LEAVE_OUT ? null : x)} options={[{ value: NEW, label: 'Người mới' }, { value: LEAVE_OUT, label: 'Không nhập dòng này' }, ...staffOptions]} />
        ) : (
          <Button type="text" style={{ paddingInline: 4, opacity: 0.7 }} aria-label={`Chọn khác, dòng ${r.row}`} onClick={() => setMore((x) => [...x, r.row])}>{v === NEW ? 'Không phải người mới?' : v === undefined ? 'Người khác' : 'Đổi'}</Button>
        )}
      </Line>
    );
  };
  const dates = offers.reduce((n, o) => n + (o.startDate ? 1 : 0) + (o.endDate ? 1 : 0), 0);
  const total = totalOf(p, a, today);
  const folded = [
    (moves.length > 0 || dates > 0) && {
      key: 'optional',
      label: `Không bắt buộc: ${[moves.length > 0 && `${num(moves.length)} người có thể đã chuyển chi nhánh`, dates > 0 && `${num(dates)} ngày vào làm, nghỉ việc`].filter(Boolean).join(', ')}`,
      children: (
        <Space orientation="vertical" size={20}>
          {moves.length > 0 && (
            <Part title="Có ai chuyển hẳn sang chi nhánh khác không?" note="Chỉ đi hỗ trợ thì để trống: ngày công vẫn được tính, chi nhánh của người đó giữ nguyên.">
              {moves.map((m) => (
                <Checkbox key={m.row} checked={a.moves.includes(m.row)} onChange={(e) => tick('moves', m.row, e.target.checked)}>{m.name}: chuyển hẳn sang {codeOf(m.branchId)} từ {fmt(m.date)}</Checkbox>
              ))}
            </Part>
          )}
          {dates > 0 && (
            <Part title="Ghi luôn ngày vào làm, ngày nghỉ việc?" note="Đánh dấu thì danh sách nhân sự được sửa theo bảng này.">
              {offers.flatMap(({ row, person, startDate, endDate }) => [
                startDate && <Checkbox key={`s${row.row}`} checked={a.starts.includes(row.row)} onChange={(e) => tick('starts', row.row, e.target.checked)}>{person.name}: vào làm từ {fmt(startDate)}</Checkbox>,
                endDate && <Checkbox key={`e${row.row}`} checked={a.ends.includes(row.row)} onChange={(e) => tick('ends', row.row, e.target.checked)}>{person.name}: nghỉ việc, ngày làm cuối {fmt(endDate)}</Checkbox>,
              ])}
            </Part>
          )}
        </Space>
      ),
    },
    others.length > 0 && left === 0 && {
      key: 'others',
      label: `${num(others.length)} người ở ${codes.join(', ')} không có tên trong bảng`,
      children: <>{others.map((s) => `${s.code} – ${s.name}`).join(', ')}. Những ngày bảng này có mà họ không chấm công thì để trống, không tính là vắng.</>,
    },
    { key: 'grid', label: 'Xem bảng công đã đọc từ file', children: <GridTable p={p} a={a} staff={staff} /> },
  ].filter((x) => x !== false);

  return (
    <Shell title={`✓ Bảng công tháng ${monthText(p.month)}${codes.length ? `, ${codes.join(' và ')}` : ''}`} total={`${num(total.people)} người · ${workText(total)} · ${num(total.off)} ngày nghỉ`} file={file.name}>
      {unsure.length > 0 && (
        <Part title="Trong bảng có ghi chi nhánh bằng chữ khác. Đó là chi nhánh nào?" note="Chỉ hỏi một lần, tháng sau hệ thống tự hiểu.">{unsure.map(branchLine)}</Part>
      )}
      {sure.length > 0 && (
        <Collapse ghost size="small" items={[{ key: 'sure', label: <>App đoán {num(sure.length)} chi nhánh: {sure.map((t) => `${t.text} = ${codeOf(a.branches[markKey(t.text)])}`).join(', ')}. <Typography.Text underline>Xem lại</Typography.Text></>, children: <Part title="Sai chỗ nào thì chọn lại chỗ đó.">{sure.map(branchLine)}</Part> }]} />
      )}
      {people.length > 0 && (
        <Part title={people.every((r) => a.people[r.row] === NEW) ? `Nhập họ tên cho ${num(people.length)} người mới` : 'Các dòng này là của ai?'} note="Chưa có mã thì để trống, hệ thống cấp mã tạm.">{people.map(personLine)}</Part>
      )}
      {ahead && <Alert type="info" showIcon title={`Các ngày sau hôm nay (${fmt(today)}) chưa được lưu. Khi tới ngày, hãy gửi lại file.`} />}
      {twice && <Alert type="warning" showIcon title={`${nameOf(twice.staffId)?.name ?? 'Một người'} đang được chọn cho cả dòng ${twice.rows[0]} và dòng ${twice.rows[1]}, trùng ngày. Hãy chọn lại một dòng.`} />}
      {problem}
      <Space wrap>
        <Button type="primary" size="large" loading={busy} disabled={left > 0 || twice !== null} onClick={() => void save()}>
          Lưu bảng công
        </Button>
        {back}
        {left > 0 && <Button type="link" size="large" onClick={toOpen}>Còn {left} câu chưa trả lời, bấm để xem</Button>}
      </Space>
      <Collapse ghost size="small" items={folded} />
    </Shell>
  );
}

/** To the first question without an answer. */
function toOpen() {
  const line = document.querySelector('[data-open]');
  line?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  (line?.querySelector<HTMLElement>('input[aria-label^="Họ tên"]') ?? line?.querySelector<HTMLElement>('button, input'))?.focus({ preventScroll: true });
}

const dayOf = (month: string, i: number) => `${month}-${String(i + 1).padStart(2, '0')}`;
/** "có công từ 12/10 đến 17/10": helps to remember whose row it is. */
function daysText(r: MonthRow, month: string): string {
  const days = r.marks.flatMap((m, i) => (m === '' || m === 'NV' ? [] : [dayOf(month, i)]));
  const short = (d: string) => fmt(d).slice(0, 5);
  return days.length ? `có công từ ${short(days[0])} đến ${short(days.at(-1)!)}` : '';
}

function Shell({ title, total, file, children }: { title: string; total?: string; file: string; children: ReactNode }) {
  return (
    <Space orientation="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Typography.Text strong style={{ fontSize: 16 }}>{title}</Typography.Text>
        {total && <div>{total}</div>}
        <div><Typography.Text type="secondary">{file}</Typography.Text></div>
      </div>
      {children}
    </Space>
  );
}

function Part({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <Typography.Text strong>{title}</Typography.Text>
      {note && <div><Typography.Text type="secondary">{note}</Typography.Text></div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>{children}</div>
    </div>
  );
}

function Line({ what, about, warn, open, children }: { what: ReactNode; about?: string; warn?: string; /** Still without an answer. */ open: boolean; children: ReactNode }) {
  return (
    <div data-open={open || undefined} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px' }}>
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        {what}
        {about && <div><Typography.Text type="secondary">{about}</Typography.Text></div>}
        {warn && <div><Typography.Text type="warning">{warn}</Typography.Text></div>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxWidth: '100%' }}>{children}</div>
    </div>
  );
}

/** The grid as the app understood it, to compare with Excel at a glance. */
function GridTable({ p, a, staff, changes }: { p: MonthPreview; a: Answers; staff: Staff[]; /** Only the rows with a change, and their days marked. */ changes?: MonthChange[] }) {
  const changeOf = (r: MonthRow) => { const id = personOf(p, a, r); return changes?.find((c) => c.staffId === (id === NEW ? -r.row : id)); };
  const dayOfRow = (r: MonthRow, i: number) => changeOf(r)?.days.find((d) => d.date === dayOf(p.month!, i));
  const who = (r: MonthRow) => {
    const id = personOf(p, a, r);
    const s = staff.find((x) => x.id === id);
    return id === null ? 'Không nhập' : id === NEW ? `${a.newPeople[r.row].name.trim()} (mới)` : s ? `${s.code} – ${s.name}` : (r.code ?? `Dòng ${r.row}`);
  };
  return (
    <div>
      <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
        {changes ? 'Ô có màu là ngày thay đổi: vàng là sửa, xanh là thêm, đỏ là bỏ. Chữ gạch ngang là số cũ.' : 'Hệ thống đọc được như sau.'} 1 = cả ngày, 0,5 = nửa ngày, OFF = nghỉ, NV = đã nghỉ việc, có giờ = đi trễ.
      </Typography.Paragraph>
      <Table<MonthRow>
        size="small"
        rowKey="row"
        dataSource={changes ? p.rows.filter(changeOf) : p.rows}
        scroll={{ x: 'max-content' }}
        pagination={{ defaultPageSize: 25, hideOnSinglePage: true, showSizeChanger: false }}
        columns={[
          { title: 'Nhân viên', key: 'who', fixed: 'left', render: (_, r) => <span style={{ display: 'block', maxWidth: 180, opacity: personOf(p, a, r) === null ? 0.5 : 1 }}>{who(r)}</span> },
          ...Array.from({ length: p.days }, (_, i) => ({
            title: <span style={{ whiteSpace: 'nowrap' }}>{i + 1}<br /><small>{WEEKDAY[new Date(`${dayOf(p.month!, i)}T00:00:00Z`).getUTCDay()]}</small></span>,
            key: `d${i}`,
            align: 'center' as const,
            onCell: (r: MonthRow) => { const d = dayOfRow(r, i); return d ? { style: { background: changeColor(d) } } : {}; },
            render: (_: unknown, r: MonthRow) => { const d = dayOfRow(r, i); return d ? <>{d.from && <s style={{ display: 'block', fontSize: 12 }}>{d.from}</s>}<b>{r.marks[i]}</b></> : <Mark text={r.marks[i]} />; },
          })),
        ]}
      />
    </div>
  );
}

function Mark({ text }: { text: string }) {
  if (text === '1' || text === '') return <>{text}</>;
  if (text === 'OFF' || text === 'NV') return <Typography.Text type="secondary">{text}</Typography.Text>;
  return <Typography.Text type={isPlain(text) ? 'warning' : undefined} strong>{text}</Typography.Text>;
}

/** What was saved, and where to look next. */
export function MonthDone({ result, sheets, onSheet, onAgain, onDetail }: { result: MonthResult; /** Grids of the same file that are not saved yet. */ sheets: string[]; onSheet: (sheet: string) => void; onAgain: () => void; onDetail: () => void }) {
  const range = 'to' in result.summary ? result.summary : null;
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={4} style={{ margin: 0 }}>
          ✓ Đã lưu bảng công tháng {monthText(result.month)}: {num(result.people)} người, {workText(result)}, {num(result.off)} ngày nghỉ
        </Typography.Title>
        <Typography.Text type="secondary">
          {[result.added > 0 && `Đã thêm ${num(result.added)} nhân viên mới.`, result.moved > 0 && `${num(result.moved)} người chuyển chi nhánh.`, result.leftOut > 0 && `${num(result.leftOut)} dòng không nhập.`, result.byMachine > 0 && `${num(result.byMachine)} ngày tính theo máy chấm công.`, result.byHand > 0 && `${num(result.byHand)} ngày theo số đã chọn trong app.`, 'Cần sửa thì sửa trong Excel rồi gửi lại file.'].filter(Boolean).join(' ')}
        </Typography.Text>
      </div>
      {!range && <Alert type="error" showIcon title="Đã lưu bảng công, nhưng số liệu chưa được cập nhật. Hãy báo kỹ thuật viên." description={'error' in result.summary ? result.summary.error : undefined} />}
      {sheets.length > 0 && (
        <Space wrap>
          Trong file còn bảng chưa nhập:
          {sheets.map((s) => <Button key={s} onClick={() => onSheet(s)}>Nhập tiếp: {s}</Button>)}
        </Space>
      )}
      <Space wrap>
        {range && (
          <Button type="primary" size="large" onClick={() => go('attendance', `month=${result.month}`)}>
            Xem báo cáo tháng {monthText(result.month)} ›
          </Button>
        )}
        <Button size="large" onClick={onAgain}>Nhập file khác</Button>
        <Button type="link" onClick={onDetail}>Chi tiết file</Button>
      </Space>
    </Space>
  );
}
