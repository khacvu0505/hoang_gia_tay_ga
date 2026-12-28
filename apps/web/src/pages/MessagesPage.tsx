// Marketing: who gets which Zalo message, counted from the last repair. What is on sends by itself every morning; answers of customers are read in the Zalo OA.
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Alert, App, Button } from 'antd';
import { Page, PageHead } from '../look/Look';
import { FrameBody } from '../look/Waiting';
import { MessageRows } from '../messages/MessageRows';
import { type Group, type Input, loadMessages, longDay, type Message, type Overview, runMessage, stopMessage, timeText } from '../messages/messages';
import { NextBox } from '../messages/NextBox';
import { RunQuestion } from '../messages/RunQuestion';
import { vnToday } from '../sales/pace';
import '../messages/messages.css';

const MessageForm = lazy(() => import('../messages/MessageForm').then((m) => ({ default: m.MessageForm })));
const NextList = lazy(() => import('../messages/NextList').then((m) => ({ default: m.NextList })));
const SentList = lazy(() => import('../messages/SentList').then((m) => ({ default: m.SentList })));
const SeeMessage = lazy(() => import('../messages/SeeMessage').then((m) => ({ default: m.SeeMessage })));

type Open = { what: 'run'; m: Message; input: Input } | { what: 'edit'; m: Message } | { what: 'new'; group: Group } | { what: 'next' } | { what: 'history' };
const inputOf = (m: Message): Input => ({ group: m.group, waitN: m.waitN, waitUnit: m.waitUnit, template: m.template.key, hour: m.hour, startDay: m.startDay, endDay: m.endDay });

export function MessagesPage() {
  const { message } = App.useApp();
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [see, setSee] = useState<string | null>(null); // over any other window
  const [busy, setBusy] = useState<number | null>(null);
  const today = vnToday();

  const load = useCallback(() => loadMessages().then((d) => { setData(d); setErr(null); }, (e: Error) => setErr(e.message)), []);
  useEffect(() => void load(), [load]);
  const close = () => setOpen(null);

  const started = (hour: number, liveFrom: string) => message.success(`Đã bật. Tin đầu tiên gửi lúc ${timeText(hour, liveFrom, today)}.`, 5);
  async function stop(m: Message) {
    setBusy(m.id);
    try {
      await stopMessage(m.id);
      message.success('Đã chuyển về nháp. App ngừng gửi tin này.');
      await load();
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Page ready={data !== null}>
      <PageHead title="Marketing" beside={<button type="button" className="hg-b hg-lk" onClick={() => setOpen({ what: 'history' })}>Lịch sử gửi</button>}>
        {longDay(today)}. Mỗi tin tự gửi qua Zalo OA của công ty, theo giờ và ngày bạn đặt. Khách trả lời thì xem trong Zalo OA.
      </PageHead>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} action={<Button onClick={() => void load()}>Thử lại</Button>} />}
      {data?.trial && <Alert type="info" showIcon title="Đang chạy thử: chưa nối Zalo OA nên chưa có tin nào tới máy khách. Danh sách và giờ gửi chạy như thật." />}
      {!data && !err && <FrameBody kind="messages" />}
      {data && (
        <>
          <NextBox data={data} today={today} onOpen={() => setOpen({ what: 'next' })} />
          <div className="hg-ms-head">
            <h2 className="hg-h">Ai nhận tin gì</h2>
            <Button onClick={() => setOpen({ what: 'new', group: 'service' })}>Thêm tin nhắn</Button>
          </div>
          <MessageRows
            data={data}
            today={today}
            busy={busy}
            on={{
              see: setSee,
              edit: (m) => setOpen({ what: 'edit', m }),
              add: (group) => setOpen({ what: 'new', group }),
              run: (m) => setOpen({ what: 'run', m, input: inputOf(m) }),
              stop: (m) => void stop(m),
            }}
          />
        </>
      )}
      {data && open?.what === 'run' && (
        <RunQuestion
          id={open.m.id}
          input={open.input}
          template={open.m.template.name}
          today={today}
          trial={data.trial}
          onClose={close}
          onRun={async () => {
            started(open.m.hour, (await runMessage(open.m.id)).liveFrom);
            close();
            void load();
          }}
        />
      )}
      <Suspense fallback={null}>
        {data && (open?.what === 'edit' || open?.what === 'new') && <MessageForm m={open.what === 'edit' ? open.m : null} group={open.what === 'edit' ? open.m.group : open.group} data={data} today={today} onSaved={() => void load()} onClose={close} />}
        {data && open?.what === 'next' && <NextList data={data} today={today} onSee={setSee} onChanged={() => void load()} onClose={close} />}
        {data && open?.what === 'history' && <SentList onSee={(name) => setSee(Object.values(data.groups).flatMap((g) => g.templates).find((t) => t.name === name)?.key ?? null)} onClose={close} />}
        {data && see && <SeeMessage template={see} data={data} today={today} onClose={() => setSee(null)} />}
      </Suspense>
    </Page>
  );
}
