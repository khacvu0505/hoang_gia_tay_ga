// The box on top: the nearest sending of the messages that run, and the way to the names. Nothing runs: no hour and no number, there is no sending.
import { Button } from 'antd';
import { vndExact } from '../sales/sales';
import { count, dm, GROUP_NAME, inOrder, nearest, type Overview, timeText } from './messages';

export function NextBox({ data, today, onOpen }: { data: Overview; today: string; onOpen: () => void }) {
  const next = nearest(data.messages);
  if (!next) {
    const [soon] = data.messages.filter((m) => m.state === 'soon').sort((a, b) => a.liveFrom!.localeCompare(b.liveFrom!) || a.hour - b.hour);
    return (
      <section className="hg-panel hg-ms-top none" aria-label="Lần gửi tới">
        <p className="hg-say">
          {soon ? <><b>Chưa gửi cho ai.</b> Tin sớm nhất là {soon.template.name}, bắt đầu lúc {timeText(soon.hour, soon.liveFrom!, today)}.</>
            : <><b>Chưa có tin nào đang chạy.</b> App không gửi cho ai. {data.messages.length ? 'Bật một dòng bên dưới để bắt đầu.' : 'Thêm tin cho một nhóm bên dưới để bắt đầu.'}</>}
        </p>
      </section>
    );
  }
  const { hour, day, people, later } = next;
  const own = inOrder(next.own).filter((m) => m.next > 0);
  const cost = own.reduce((n, m) => n + m.next * m.template.price, 0);
  return (
    <section className="hg-panel hg-ms-top" aria-label="Lần gửi tới">
      <div>
        <p className="hg-lb">{timeText(hour, day, today)}{day > today && `, ${dm(day)}`}</p>
        <div className="hg-n hg-big">{count(people)}<small>khách</small></div>
      </div>
      <p className="hg-say">
        {people > 0 ? (
          <>App sẽ tự gửi {own.map((m, i) => <span key={m.id}>{i > 0 && ', '}<b>{m.template.name}</b> cho {count(m.next)} khách {GROUP_NAME[m.group].toLowerCase()}</span>)}. Giá Zalo khoảng <b>{vndExact(cost)}</b>, chưa VAT.</>
        ) : <><b>Lần này chưa có ai cần gửi.</b> App xem lại danh sách mỗi ngày.</>}
        {later && <> Sau đó: {count(later.people)} khách lúc {timeText(later.hour, later.day, today)}.</>}
      </p>
      <Button type={people > 0 ? 'primary' : 'default'} onClick={onOpen}>Xem danh sách</Button>
    </section>
  );
}
