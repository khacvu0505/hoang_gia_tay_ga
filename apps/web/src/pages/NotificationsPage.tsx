// Thông báo: the owner sets the hours and the receivers; the server sends the attendance message by itself.
// Every change is saved at once, so there is no "Lưu" to forget.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, App, Button, Card, Divider, Modal, Radio, Space, Spin, Switch, Tag, TimePicker, Typography } from 'antd';
import { DeleteOutlined, PlusOutlined, SendOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { blocker, lastText, listTimes, loadOverview, MAX_TIMES, newCode, nextTime, removeReceiver, resultText, saveSettings, sendTest, type Overview } from '../reports';

export function NotificationsPage() {
  const { message, modal } = App.useApp();
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const [code, setCode] = useState<{ code: string; botName: string; minutes: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const o = await loadOverview();
      setData(o);
      setErr(null);
      return o;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    }
  }, []);
  useEffect(() => void load(), [load]);

  /** Runs one change, then shows what the server has now (also after an error). */
  async function run(work: () => Promise<unknown>, done?: string) {
    setBusy(true);
    try {
      await work();
      if (done) message.success(done);
    } catch (e) {
      message.error((e as Error).message, 6);
    }
    await load();
    setBusy(false);
  }
  /** Shown at once and saved behind it, so the switch moves under the finger; an error puts the saved value back. */
  async function save(change: Partial<Pick<Overview, 'enabled' | 'times'>>) {
    if (!data) return;
    const next = { enabled: data.enabled, times: data.times, ...change };
    next.times = [...next.times].sort();
    setData({ ...data, ...next });
    try {
      await saveSettings(next);
      message.success({ content: 'Đã lưu.', key: 'saved' });
    } catch (e) {
      message.error((e as Error).message, 6);
      await load();
    }
  }

  if (!data) return err ? <Alert type="error" showIcon title={`Không tải được: ${err}`} /> : <Spin />;
  const problem = blocker(data);
  const setTime = (i: number, t: string) => {
    if (t === data.times[i]) return;
    if (data.times.includes(t)) return void message.warning(`Đã có giờ ${t}.`);
    void save({ times: data.times.map((x, k) => (k === i ? t : x)) });
  };

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%', maxWidth: 640 }}>
      <div>
        <Typography.Title level={3} style={{ marginTop: 0, marginBottom: 4 }}>
          Thông báo
        </Typography.Title>
        <Typography.Text type="secondary">Hệ thống tự gửi báo cáo chấm công theo giờ bạn chọn.</Typography.Text>
      </div>
      {err && <Alert type="error" showIcon title={`Không tải được: ${err}`} />}
      {problem && <Alert type="warning" showIcon title={problem} />}
      <Card>
        {/* The whole line is a label: a tap on the words also switches. */}
        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, cursor: 'pointer' }}>
          <span>
            <span style={{ display: 'block', fontWeight: 600, fontSize: 16 }}>Tự động gửi báo cáo</span>
            <Typography.Text type="secondary">{data.enabled ? `Đang bật, gửi lúc ${listTimes(data.times)} mỗi ngày` : 'Đang tắt'}</Typography.Text>
          </span>
          <Switch checked={data.enabled} aria-label="Tự động gửi báo cáo" onChange={(enabled) => void save({ enabled })} style={{ flexShrink: 0 }} />
        </label>
        <Divider />
        <Row label="Giờ gửi mỗi ngày" hint="Nếu số liệu chưa có gì mới so với lần gửi trước thì không gửi.">
          <Space wrap>
            {data.times.map((t, i) => (
              <Space.Compact key={t}>
                <TimePicker value={dayjs(`2026-01-01T${t}`)} format="HH:mm" minuteStep={5} allowClear={false} showNow={false} inputReadOnly style={{ width: 100 }} aria-label={`Giờ gửi ${i + 1}`} onChange={(v) => v && setTime(i, v.format('HH:mm'))} />
                {data.times.length > 1 && <Button icon={<DeleteOutlined />} aria-label={`Bỏ giờ ${t}`} onClick={() => void save({ times: data.times.filter((x) => x !== t) })} />}
              </Space.Compact>
            ))}
            {data.times.length < MAX_TIMES && (
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => void save({ times: [...data.times, nextTime(data.times)] })}>
                Thêm giờ
              </Button>
            )}
          </Space>
        </Row>
        <Divider />
        <Row label="Gửi qua" hint={data.zalo.ready ? `Đã nối với ${data.zalo.botName}` : data.zalo.problem ? `Zalo chưa dùng được: ${data.zalo.problem}.` : 'Zalo chưa được nối.'}>
          <Radio.Group value="zalo">
            <Radio value="zalo">Zalo</Radio>
            <Radio value="email" disabled>
              Email <Tag>Sắp có</Tag>
            </Radio>
          </Radio.Group>
        </Row>
        <Divider />
        <Row label="Người nhận" hint={data.receivers.length === 0 ? 'Chưa có ai.' : undefined}>
          <Space wrap>
            {data.receivers.map((r) => (
              <Tag
                key={r.id}
                closable
                style={{ fontSize: 14, padding: '4px 8px' }}
                onClose={(e) => {
                  e.preventDefault(); // stays until the server has removed it
                  modal.confirm({ title: `Không gửi cho ${r.name} nữa?`, okText: 'Bỏ', cancelText: 'Huỷ', onOk: () => run(() => removeReceiver(r.id), `Đã bỏ ${r.name}.`) });
                }}
              >
                {r.name}
              </Tag>
            ))}
            {/* Never greyed: when it cannot work yet, a tap says what to do first. */}
            <Button type="dashed" icon={<PlusOutlined />} onClick={() => (data.zalo.ready ? void run(async () => setCode(await newCode())) : setHelp(true))}>
              Thêm người nhận
            </Button>
          </Space>
        </Row>
      </Card>
      <Space wrap align="center">
        <Button
          icon={<SendOutlined />}
          loading={busy}
          onClick={() => {
            if (!data.zalo.ready) return setHelp(true);
            if (data.receivers.length === 0) return void message.warning('Chưa có người nhận. Hãy bấm Thêm người nhận trước.');
            void run(async () => {
              const r = await sendTest();
              if (r.note) message.warning(`Gửi thử: ${resultText(r)}`, 8);
              else message.success(`Gửi thử: ${resultText(r)}.`);
            });
          }}
        >
          Gửi thử ngay
        </Button>
        {data.last && <Typography.Text type="secondary">{lastText(data.last)}</Typography.Text>}
      </Space>
      {help && (
        <Modal open title="Cần nối Zalo trước" footer={<Button type="primary" onClick={() => setHelp(false)}>Đã hiểu</Button>} onCancel={() => setHelp(false)}>
          <Typography.Paragraph>{data.zalo.problem ? `Zalo đang báo: ${data.zalo.problem}.` : 'Hệ thống chưa có bot Zalo để gửi tin.'} Việc này chỉ làm một lần:</Typography.Paragraph>
          <ol style={{ paddingLeft: 20, margin: 0 }}>
            <li>Trên Zalo, mở <b>Zalo Bot Manager</b> và bấm <b>Tạo bot</b>.</li>
            <li>Zalo gửi lại một mã bí mật. Chuyển mã đó cho kỹ thuật viên để nối vào hệ thống.</li>
            <li>Quay lại đây bấm <b>Thêm người nhận</b>.</li>
          </ol>
        </Modal>
      )}
      {code && <CodeModal {...code} before={data.receivers.map((r) => r.id)} load={load} onClose={() => setCode(null)} />}
    </Space>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <div style={{ marginBottom: 8, fontWeight: 600 }}>{label}</div>
      {children}
      {hint && <Typography.Text type="secondary" style={{ display: 'block', marginTop: 6 }}>{hint}</Typography.Text>}
    </div>
  );
}

/** Shows the code and looks every 3 seconds whether the person has arrived. */
function CodeModal({ code, botName, minutes, before, load, onClose }: { code: string; botName: string; minutes: number; before: number[]; load: () => Promise<Overview | null>; onClose: () => void }) {
  const { message } = App.useApp();
  const [known] = useState(before);
  const [over, setOver] = useState(false);

  useEffect(() => {
    const end = Date.now() + minutes * 60_000;
    let stop = false;
    let timer = 0;
    const look = async () => {
      if (Date.now() > end) return setOver(true);
      const o = await load();
      if (stop) return;
      const added = o?.receivers.find((r) => !known.includes(r.id));
      if (added) {
        message.success(`Đã thêm ${added.name}.`);
        return onClose();
      }
      timer = window.setTimeout(() => void look(), 3000);
    };
    timer = window.setTimeout(() => void look(), 3000);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
    // Runs once per code: the parent re-renders on every look.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Modal open title="Thêm người nhận" footer={<Button onClick={onClose}>Đóng</Button>} onCancel={onClose}>
      {over ? (
        <Alert type="warning" showIcon title="Mã đã hết hạn. Hãy đóng lại và bấm Thêm người nhận lần nữa." />
      ) : (
        <>
          <Typography.Paragraph>
            Người nhận mở Zalo, tìm <b>{botName}</b> và nhắn mã này:
          </Typography.Paragraph>
          <Typography.Paragraph copyable={{ text: code, tooltips: ['Chép mã', 'Đã chép'] }} style={{ fontSize: 32, fontWeight: 600, letterSpacing: 4, textAlign: 'center' }}>
            {code.slice(0, 3)} {code.slice(3)}
          </Typography.Paragraph>
          <Typography.Text type="secondary">
            <Spin size="small" /> Đang chờ tin nhắn. Mã dùng được trong {minutes} phút.
          </Typography.Text>
        </>
      )}
    </Modal>
  );
}
