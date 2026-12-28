// "What does the customer get?" One template on the screen of a phone, with a made-up customer.
import { useState } from 'react';
import { PayWindow } from '../payroll/PayWindow';
import { vndExact } from '../sales/sales';
import { GROUP_ORDER, type Overview, sampleDay, usualWait } from './messages';
import { SAMPLES } from './samples';
import { ZaloPhone } from './ZaloCard';

export function SeeMessage({ template, data: { groups, messages, trial }, today, onClose }: { template: string; data: Overview; today: string; onClose: () => void }) {
  const [key, setKey] = useState(template);
  const all = GROUP_ORDER.flatMap((g) => groups[g].templates);
  const now = all.find((t) => t.key === key);
  const group = GROUP_ORDER.find((g) => groups[g].templates.some((t) => t.key === key)) ?? 'repaired';
  const wait = usualWait(group, groups[group].waits);
  const hour = messages.find((m) => m.template.key === key)?.hour ?? 9;
  return (
    <PayWindow title="Tin khách nhận được" width={720} err={null} busy={false} onClose={onClose}>
      <div className="hg-ms-see">
        <ZaloPhone template={key} hour={hour} day={sampleDay(today, wait.n, wait.unit)} />
        <div className="hg-ms-pick" role="group" aria-label="Chọn mẫu tin">
          {all.map((t) => <button key={t.key} type="button" className="hg-b" aria-pressed={t.key === key} onClick={() => setKey(t.key)}>{t.name}</button>)}
        </div>
        <div className="about">
          <p><b>Tự thay theo từng khách:</b> {SAMPLES[key]?.voucher ? 'tên khách' : 'tên, xe, ngày, chi nhánh'}.</p>
          <p><b>Giống nhau cho mọi khách:</b> lời tin và nút bấm.</p>
          {SAMPLES[key]?.voucher && <p>Mức giảm, điều kiện và hạn dùng là ví dụ.</p>}
          {now && <p>Giá Zalo {vndExact(now.price)} mỗi tin, chưa VAT và phụ phí nút bấm.</p>}
          <p className="hg-lb">Tên khách trong hình là ví dụ.{trial && ' Lời tin cũng là ví dụ: Zalo phải duyệt mẫu trước khi gửi thật.'}</p>
        </div>
      </div>
    </PayWindow>
  );
}
