// Top right of Tổng quan: up to which day the sổ thu and the attendance are in. A press says what is missing and where to add it.
import { useEffect, useState, type ReactNode } from 'react';
import { Button, Modal } from 'antd';
import dayjs from 'dayjs';
import { go } from '../App';
import type { AttendanceDay } from '../dashboard/attendanceDay';
import { loadPages, type PageRow } from '../ledger/ledger';
import { vndExact } from '../sales/sales';
import { dm, type MonthView } from '../sales/view';
import { addressOf } from '../text';
import { ONLY_LOOK } from './ItemsWindow';
import { missingWords } from '../sales/pace';

const NAMES = 5;
const names = (l: { name: string }[]) => l.slice(0, NAMES).map((b) => addressOf(b.name)).join(', ') + (l.length > NAMES ? ` và ${l.length - NAMES} chi nhánh khác` : '');
type Line = [what: string, words: ReactNode];

function Fresh({ name, date, state, ok, lines, action, onAction }: { name: string; date: string; state: string; ok: boolean; lines: Line[]; action: string; onAction: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="hg-b ov-fresh" onClick={() => setOpen(true)}>
        <span>
          {name} đến {dm(date)}
        </span>
        <small className={ok ? undefined : 'no'}>{state}</small>
      </button>
      <Modal open={open} title={`${name} đến ${dm(date)}`} footer={<Button type="primary" onClick={onAction}>{action}</Button>} onCancel={() => setOpen(false)} mask={ONLY_LOOK} width={520}>
        <dl className="ov-facts">
          {lines.map(([what, words]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>{words}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    </>
  );
}

/** The days in between when the whole company was closed: named, so nobody looks for them. */
const closedLine = (closed: string | null): Line[] => (closed ? [['Cả công ty nghỉ', closed]] : []);
const daysLine = (missing: string[]): Line => ['Ngày chưa có', missing.length ? `${missing.length} ngày: ${missing.map(dm).join(', ')}` : 'Không thiếu ngày nào'];

export function BookFresh({ view, date, missing, closed, waiting, sample }: { view: MonthView; date: string; missing: string[]; closed: string | null; waiting: number; sample: boolean }) {
  const lacking = view.noBook.length + view.waits.length;
  return (
    <Fresh
      name="Sổ thu"
      date={date}
      ok={!missing.length && !lacking}
      state={missingWords(missing) ?? (lacking ? `thiếu ${lacking} chi nhánh` : 'đã về đủ')}
      lines={[
        daysLine(missing),
        ...closedLine(closed),
        ...(view.noBook.length ? [[`Chưa có sổ ngày ${dm(date)}`, names(view.noBook)] as Line] : []),
        ...(view.waits.length ? [[`Chờ duyệt ngày ${dm(date)}`, names(view.waits)] as Line] : []),
        ...(waiting ? [['Dòng chờ duyệt', <Waiting key="w" total={waiting} />] as Line] : []),
        ...(sample ? [['Lưu ý', 'Đang có số liệu mẫu, không phải số thật'] as Line] : []),
      ]}
      action="Mở Duyệt sổ thu"
      onAction={() => go('ledger')}
    />
  );
}

/** The waiting lines by the day written on the page: 16 lines of October must not look like they belong to yesterday. */
function Waiting({ total }: { total: number }) {
  const [pages, setPages] = useState<PageRow[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadPages().then((p) => alive && setPages(p.pages), () => undefined); // then only the total stands
    return () => {
      alive = false;
    };
  }, []);
  const by = new Map<string, { lines: number; money: number }>();
  for (const p of (pages ?? []).filter((x) => x.draft > 0)) {
    const day = p.date ?? '';
    const old = by.get(day) ?? { lines: 0, money: 0 };
    by.set(day, { lines: old.lines + p.draft, money: old.money + p.draftMoney });
  }
  const days = [...by].sort(([a], [b]) => b.localeCompare(a));
  if (!days.length) return <>{total} dòng</>;
  return (
    <>
      {days.slice(0, NAMES).map(([day, x]) => (
        <span key={day} className="ov-line">
          {day ? `Ngày ${dayjs(day).format('DD/MM/YYYY')}` : 'Chưa rõ ngày'}: {x.lines} dòng, {vndExact(x.money)}
        </span>
      ))}
      {days.length > NAMES && <span className="ov-line">và {days.length - NAMES} ngày khác</span>}
    </>
  );
}

export function AttendanceFresh({ day, date, missing, closed }: { day: AttendanceDay; date: string; missing: string[]; closed: string | null }) {
  const notSent = day.branches.filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0);
  const shut = day.branches.filter((b) => b.sourceStatus === 'closed');
  return (
    <Fresh
      name="Chấm công"
      date={date}
      ok={!missing.length && !notSent.length}
      state={missingWords(missing) ?? (notSent.length ? `thiếu ${notSent.length} chi nhánh` : 'đã về đủ')}
      lines={[
        daysLine(missing),
        ...closedLine(closed),
        [`Ngày ${dm(date)}`, notSent.length ? `${notSent.length} chi nhánh chưa gửi: ${names(notSent)}` : 'Các chi nhánh đã gửi đủ'],
        ...(shut.length ? [['Chi nhánh nghỉ', names(shut)] as Line] : []),
        ...(day.lastUpload ? [['Lần nhập gần nhất', dayjs(day.lastUpload).format('HH:mm DD/MM/YYYY')] as Line] : []),
      ]}
      action="Nhập chấm công"
      onAction={() => go('upload')}
    />
  );
}
