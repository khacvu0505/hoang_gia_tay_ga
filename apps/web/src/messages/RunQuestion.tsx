// Asked before a message starts: from when, to whom, how many the first time. Nothing is saved before "Chạy" is pressed.
import { useEffect, useState } from 'react';
import { Alert, Modal } from 'antd';
import { vndExact } from '../sales/sales';
import { afterText, count, dmy, type First, GROUP_NAME, type Input, loadFirst, timeText, waitText } from './messages';

/** `id`: null when it is not saved yet. `onRun` may throw: the reason stands in the window. */
export function RunQuestion({ id, input, template, today, trial, onRun, onClose }: { id: number | null; input: Input; template: string; today: string; trial: boolean; onRun: () => Promise<void>; onClose: () => void }) {
  const [first, setFirst] = useState<First | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    loadFirst(input, id).then((f) => !gone && setFirst(f), (e: Error) => !gone && setErr(e.message));
    return () => {
      gone = true;
    };
  }, [input, id]);

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      await onRun();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal open centered width={520} title="Chạy tin này?" okText="Chạy" cancelText="Quay lại" okButtonProps={{ disabled: !first }} confirmLoading={busy} mask={{ closable: !busy }} onOk={() => void run()} onCancel={onClose}>
      <div className="hg-ms-sure">
        <p>Từ <b>{first ? timeText(input.hour, first.liveFrom, today) : `${input.hour}:00 …`}</b>, app tự gửi mỗi ngày vào giờ này. Không cần ai bấm duyệt.</p>
        <dl>
          <dt>Tin</dt><dd>{template}</dd>
          <dt>Gửi cho</dt><dd>{GROUP_NAME[input.group]}, {waitText(input.waitN, input.waitUnit)} {afterText(input.group)}</dd>
          <dt>Kết thúc</dt><dd>{input.endDay ? `Hết ngày ${dmy(input.endDay)}` : 'Chưa đặt, chạy tới khi tắt'}</dd>
          {first?.people !== null && <><dt>Lần đầu</dt><dd>{first ? `${count(first.people!)} khách, khoảng ${vndExact(first.cost!)}, chưa VAT` : 'Đang đếm…'}</dd></>}
        </dl>
        <p className="hg-lb">Chỉ gửi cho khách tới hạn từ ngày bắt đầu trở đi. Khách đã quá hạn từ trước không nhận tin này.</p>
        {trial && <p className="hg-lb">Đang chạy thử: chưa nối Zalo OA nên chưa có tin nào tới máy khách.</p>}
        {err && <Alert type="error" showIcon title={err} />}
      </div>
    </Modal>
  );
}
