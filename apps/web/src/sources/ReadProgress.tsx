// How far "Đọc ngay" is: a turning circle and a bar while it reads, then what came of it and where to look.
import { LoadingOutlined } from '@ant-design/icons';
import { Progress as Bar } from 'antd';
import { go } from '../App';
import { progressOf, type Reading, type Run } from './telegram';

export function ReadProgress({ run, left, busy, reading }: { run: Run; left: number; busy: boolean; reading: Extract<Reading, { on: true }> }) {
  const { done, total, text } = progressOf(run, left, busy, reading.failed);
  const stopped = !busy && done < total;
  return (
    <div className="tg-run">
      <div role="status">
        {busy && <LoadingOutlined spin aria-hidden style={{ fontSize: 20, color: 'var(--acc)' }} />}
        <span>{text}</span>
        {!busy && done > 0 && <a onClick={() => go('ledger')}>Xem ở Duyệt sổ thu ›</a>}
      </div>
      {stopped && reading.problem && <div className="tg-note">{reading.problem}</div>}
      <Bar percent={total ? Math.round((done / total) * 100) : 100} status={busy ? 'active' : stopped ? 'exception' : 'success'} showInfo={false} size="small" aria-label="Tiến độ đọc ảnh" />
    </div>
  );
}
