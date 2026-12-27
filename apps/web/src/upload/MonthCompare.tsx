// Where the file differs from the punches and from the month that is already there: a choice for each day, then one yes. The worst first: people who lose their công.
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Button, Radio, Select, Space, Typography } from 'antd';
import { dayRanges } from '../dashboard/month';
import { changeColor, choicesOf, compareGroups, machineText, monthText, outcome, questionKey, typedStart, workOf, type Choice, type MonthChange, type MonthQuestion } from './month';

const num = (n: number) => n.toLocaleString('vi-VN');
const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

const DIFFERENT = changeColor({ from: '1', to: 'OFF' });
/** More days than this in a part are behind a button. */
const FIRST = 20;

type Props = {
  month: string; file: string; exists: boolean; changes: MonthChange[]; questions: MonthQuestion[]; again: boolean;
  branches: { value: number; label: string }[]; choices: Record<string, Choice>; onChoose: (more: Record<string, Choice>) => void; busy: boolean; problem: ReactNode; onYes: () => void; onBack: () => void; /** The grid with the changed days marked. */ children: ReactNode;
};

export function MonthCompare({ month, file, exists, changes, questions, again, branches, choices, onChoose, busy, problem, onYes, onBack, children }: Props) {
  useEffect(() => void window.scrollTo({ top: 0 }), []); // void: newer Chrome gives back a promise, which React takes for a clean-up
  const { removed, added, filled } = compareGroups(changes);
  const [machine, edited] = [questions.filter((q) => q.why), questions.filter((q) => !q.why)];
  const same = changes.length === 0 && questions.length === 0;
  const part = { branches, choices, onChoose, busy };
  return (
    <Space orientation="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Typography.Text strong style={{ fontSize: 16 }}>
          {same ? `File này giống bảng công tháng ${monthText(month)} đang có` : exists && changes.length ? `Tháng ${monthText(month)} đã có bảng công. File này sẽ thay đổi:` : `Bảng công tháng ${monthText(month)} có ngày khác với máy chấm công`}
        </Typography.Text>
        <br />
        <Typography.Text type="secondary">{file}</Typography.Text>
      </div>

      {again && <Alert type="info" showIcon title="Dữ liệu vừa có thay đổi nên chưa lưu. Hãy xem lại các ngày bên dưới rồi bấm lưu lần nữa." />}

      {removed.length > 0 && (
        <Alert
          type="error"
          showIcon
          style={{ background: changeColor({ from: '1', to: null }) }}
          title={`${num(removed.length)} người không có trong file này, sẽ bị xóa công tháng ${monthText(month)}`}
          description={
            <>
              <div style={{ margin: '4px 0 8px' }}>Nếu bạn chỉ gửi vài dòng đã sửa thì hãy quay lại và gửi cả bảng.</div>
              {removed.map((c) => <div key={c.staffId}><b>{c.name}</b>: mất {num(workOf(c.days, 'from'))} công</div>)}
            </>
          }
        />
      )}

      {machine.length > 0 && <Days title={`Khác với máy chấm công: ${num(machine.length)} ngày`} list={machine} other="machine" otherText="Chọn hết theo máy" {...part} />}
      {edited.length > 0 && <Days title={`Khác với bảng công đã lưu: ${num(edited.length)} ngày`} list={edited} other="old" otherText="Giữ hết số cũ" {...part} />}

      {added.length > 0 && (
        <Group title={`Thêm người: ${num(added.length)} người`}>
          {added.map((c) => (
            <Person key={c.staffId} name={c.name}>
              <Chip color={changeColor({ from: null, to: '1' })}>+{num(workOf(c.days, 'to'))} công, ngày {dayRanges(c.days.map((d) => d.date))}</Chip>
            </Person>
          ))}
        </Group>
      )}

      {filled.map((g) => (
        <Group key={g.days} title={`Thêm ngày ${g.days}: ${num(g.names.length)} người`}>
          <Typography.Text type="secondary">{g.names.join(', ')}</Typography.Text>
        </Group>
      ))}

      {changes.length > 0 && children}
      {problem}
      <Space wrap>
        <Button type="primary" size="large" danger={removed.length > 0} loading={busy} onClick={onYes}>
          {removed.length ? `Xóa công của ${num(removed.length)} người và thay bảng` : same ? 'Vẫn lưu lại' : 'Cập nhật và lưu'}
        </Button>
        <Button size="large" disabled={busy} onClick={onBack}>Quay lại, chưa lưu</Button>
      </Space>
    </Space>
  );
}

/** Days that differ, one choice each. The sheet is chosen at the start, so when it is right nothing has to be pressed here. */
function Days({ title, list, other, otherText, branches, choices, onChoose, busy }: { title: string; list: MonthQuestion[]; /** The answer for all of them besides the sheet. */ other: 'machine' | 'old'; otherText: string } & Pick<Props, 'branches' | 'choices' | 'onChoose' | 'busy'>) {
  const [all, setAll] = useState(false);
  const every = (c: Choice) => onChoose(Object.fromEntries(list.map((q) => [questionKey(q), c])));
  const shown = all ? list : list.slice(0, FIRST);
  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px' }}>
        <Typography.Text strong style={{ marginRight: 'auto' }}>{title}</Typography.Text>
        {list.length > 1 && (
          <>
            <Button disabled={busy} onClick={() => every('sheet')}>Chọn hết theo file này</Button>
            <Button disabled={busy} onClick={() => every(other)}>{otherText}</Button>
          </>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        {shown.map((q) => <Day key={questionKey(q)} q={q} branches={branches} value={choices[questionKey(q)] ?? 'sheet'} busy={busy} onChange={(c) => onChoose({ [questionKey(q)]: c })} />)}
        {shown.length < list.length && <div><Button onClick={() => setAll(true)}>Xem thêm {num(list.length - shown.length)} ngày</Button></div>}
      </div>
    </div>
  );
}

function Day({ q, branches, value, busy, onChange }: { q: MonthQuestion; branches: Props['branches']; value: Choice; busy: boolean; onChange: (c: Choice) => void }) {
  const typed = typeof value === 'object' ? value : null;
  const label = `${q.name}, ngày ${dm(q.date)}`;
  const codeOf = (id: number) => branches.find((b) => b.value === id)?.label.split(' – ')[0] ?? '';
  const after = outcome(q, value, codeOf);
  const more = after.work - outcome(q, 'sheet', codeOf).work;
  return (
    <div style={{ borderLeft: `4px solid ${DIFFERENT}`, paddingLeft: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}>
        <span>{q.name}</span>
        <Chip color={DIFFERENT}><b>{dm(q.date)}</b></Chip>
        {q.why && <Typography.Text type="secondary">{machineText(q)}</Typography.Text>}
      </div>
      <Radio.Group aria-label={label} disabled={busy} value={typed ? 'typed' : value} onChange={(e) => onChange(e.target.value === 'typed' ? typedStart(q) : (e.target.value as Choice))} style={{ display: 'flex', flexWrap: 'wrap', gap: '0 12px' }}>
        {[...choicesOf(q, codeOf(q.branchId)), { value: 'typed', label: 'Sửa' }].map((c) => <Radio key={c.value} value={c.value} style={{ minHeight: 44, alignItems: 'center' }}>{c.label}</Radio>)}
      </Radio.Group>
      {typed && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          <Select aria-label={`Công, ${label}`} size="large" disabled={busy} style={{ width: 130 }} value={typed.kind} onChange={(kind) => onChange({ ...typed, kind })} options={[{ value: 'full', label: 'Cả ngày' }, { value: 'half', label: 'Nửa ngày' }, { value: 'off', label: 'Nghỉ' }]} />
          {typed.kind !== 'off' && <Select aria-label={`Chi nhánh, ${label}`} size="large" disabled={busy} style={{ width: 300, maxWidth: '100%' }} value={typed.branchId} onChange={(branchId) => onChange({ ...typed, branchId })} options={branches} showSearch={{ optionFilterProp: 'label' }} />}
        </div>
      )}
      <div aria-live="polite" style={{ marginTop: 4 }}>
        → Sẽ tính: <b>{after.text}</b>
        {more !== 0 && <Typography.Text type="secondary"> ({more > 0 ? 'nhiều' : 'ít'} hơn sheet {num(Math.abs(more))} công)</Typography.Text>}
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <Typography.Text strong>{title}</Typography.Text>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>{children}</div>
    </div>
  );
}

const Chip = ({ color, children }: { color: string; children: ReactNode }) => <span style={{ background: color, borderRadius: 6, padding: '3px 8px' }}>{children}</span>;

function Person({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px' }}>
      <span style={{ flex: '0 0 220px' }}>{name}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, flex: '1 1 240px' }}>{children}</div>
    </div>
  );
}
