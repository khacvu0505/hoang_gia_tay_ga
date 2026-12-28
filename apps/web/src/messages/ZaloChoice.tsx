// In the window of a customer: gets messages of the company or not. They asked to stop at the counter or by phone.
import { useEffect, useState } from 'react';
import { App, Button } from 'antd';
import { loadStops, setStop } from './messages';

export function ZaloChoice({ customerId }: { customerId: number }) {
  const { message } = App.useApp();
  const [off, setOff] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    // Not loaded: the line stays away, the rest of the customer is still there.
    loadStops().then((l) => !gone && setOff(l.some((s) => s.customerId === customerId)), () => undefined);
    return () => {
      gone = true;
    };
  }, [customerId]);
  if (off === null) return null;

  async function change() {
    setBusy(true);
    try {
      await setStop(customerId, !off);
      setOff(!off);
      message.success(off ? 'Khách này nhận tin lại như thường.' : 'Khách này sẽ không nhận tin nào nữa.');
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      Tin nhắn Zalo: <b>{off ? 'không nhận nữa' : 'có nhận'}</b>
      <Button type="link" size="small" loading={busy} onClick={() => void change()}>{off ? 'Cho nhận lại' : 'Ngừng gửi cho khách này'}</Button>
    </div>
  );
}
