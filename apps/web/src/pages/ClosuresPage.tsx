// Lịch nghỉ chi nhánh: set the days a branch (or every branch) is closed — Tết, a staff trip, repairs.
// On those days its staff are not counted absent and the branch is not "chưa gửi". Saving rebuilds the summary.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, App, AutoComplete, Button, Card, Col, DatePicker, Form, Radio, Row, Segmented, Select, Space, Table, Tag, Typography } from 'antd';
import { Page, PageHead } from '../look/Look';
import { phoneRows } from '../look/phoneRows';
import dayjs, { type Dayjs } from 'dayjs';
import { api } from '../api';
import { foldSearch, DAY_FORMATS } from '../text';
import {
  createClosure,
  dayCount,
  deleteClosure,
  isPast,
  loadClosures,
  MAX_REASON,
  REASON_SUGGESTIONS,
  updateClosure,
  type Closure,
  type Rebuilt,
} from '../closures/closures';

type Branch = { id: number; code: string; name: string; staffCount: number };
type FormValues = { scope: 'all' | 'some'; branchIds?: number[]; dates: [Dayjs, Dayjs]; reason: string };
type Show = 'upcoming' | 'past' | 'all';

const D = 'YYYY-MM-DD';
const fmt = (d: string) => dayjs(d).format('DD/MM/YYYY');
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

const rebuiltText = (r: Rebuilt) => (r ? ` Đã tính lại chấm công từ ${fmt(r.from)} đến ${fmt(r.to)}.` : '');

export function ClosuresPage() {
  const { message, modal } = App.useApp();
  const half = useRef<Dayjs | null>(null); // first day chosen, last day not yet
  const [form] = Form.useForm<FormValues>();
  const [closures, setClosures] = useState<Closure[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<Closure | null>(null);
  const [show, setShow] = useState<Show>('upcoming');
  const [branchFilter, setBranchFilter] = useState<number | null>(null);
  const today = vnToday();

  const scope = Form.useWatch('scope', form);

  const load = useCallback(async () => {
    const [c, b] = await Promise.all([loadClosures(), api<Branch[]>('/branches')]);
    setClosures(c);
    setBranches(b);
  }, []);

  useEffect(() => {
    load()
      .catch((e: Error) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [load]);

  const reset = useCallback(() => {
    setEditing(null);
    form.resetFields();
  }, [form]);

  function startEdit(c: Closure) {
    setEditing(c);
    form.setFieldsValue({
      scope: c.branchId === null ? 'all' : 'some',
      branchIds: c.branchId === null ? [] : [c.branchId],
      dates: [dayjs(c.dateFrom), dayjs(c.dateTo)],
      reason: c.reason,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const branchLabel = (id: number) => {
    const b = branches.find((x) => x.id === id);
    return b ? `${b.code} – ${b.name}` : `#${id}`;
  };

  async function save() {
    const v = await form.validateFields();
    const dateFrom = v.dates[0].format(D);
    const dateTo = v.dates[1].format(D);
    const reason = v.reason.trim();
    const ids = v.scope === 'all' ? null : (v.branchIds ?? []);
    const who = ids === null ? 'tất cả chi nhánh' : ids.length === 1 ? branchLabel(ids[0]) : `${ids.length} chi nhánh`;
    const when = dateFrom === dateTo ? `ngày ${fmt(dateFrom)}` : `từ ${fmt(dateFrom)} đến ${fmt(dateTo)}`;

    const run = async () => {
      setSaving(true);
      try {
        if (editing) {
          const res = await updateClosure(editing.id, { branchId: ids === null ? null : ids[0], dateFrom, dateTo, reason });
          message.success(`Đã lưu thay đổi.${rebuiltText(res.rebuilt)}`, 5);
        } else {
          const res = await createClosure({ branchIds: ids, dateFrom, dateTo, reason });
          message.success(`Đã đặt nghỉ cho ${who}, ${when}.${rebuiltText(res.rebuilt)}`, 5);
        }
        reset();
        await load();
      } catch (e) {
        message.error((e as Error).message);
      } finally {
        setSaving(false);
      }
    };

    // Past days change numbers people may have seen already: ask first. Future days just save.
    const touchesPast = dateFrom <= today || (editing !== null && editing.dateFrom <= today);
    if (!touchesPast) return run();
    modal.confirm({
      title: editing ? 'Lưu thay đổi ngày nghỉ?' : 'Đặt ngày nghỉ?',
      content: `${who[0].toUpperCase()}${who.slice(1)}, ${when} (${reason}). Số liệu chấm công những ngày này sẽ được tính lại: nhân viên không bị tính vắng.`,
      okText: 'Lưu và tính lại',
      cancelText: 'Huỷ',
      onOk: run,
    });
  }

  function remove(c: Closure) {
    modal.confirm({
      title: 'Xoá ngày nghỉ này?',
      content: `${c.branch ? `${c.branch.code} – ${c.branch.name}` : 'Tất cả chi nhánh'}, ${fmt(c.dateFrom)}${c.dateTo !== c.dateFrom ? ` – ${fmt(c.dateTo)}` : ''} (${c.reason}). Những ngày này sẽ được tính như ngày mở cửa bình thường.`,
      okText: 'Xoá',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          const res = await deleteClosure(c.id);
          message.success(`Đã xoá.${rebuiltText(res.rebuilt)}`, 5);
          if (editing?.id === c.id) reset();
          await load();
        } catch (e) {
          message.error((e as Error).message);
        }
      },
    });
  }

  const shown = useMemo(
    () =>
      closures
        .filter((c) => (show === 'all' ? true : show === 'past' ? isPast(c, today) : !isPast(c, today)))
        .filter((c) => branchFilter === null || c.branchId === null || c.branchId === branchFilter)
        // Upcoming: soonest first. Past / all: newest first (the API order).
        .sort((a, b) => (show === 'upcoming' ? a.dateFrom.localeCompare(b.dateFrom) : 0)),
    [closures, show, branchFilter, today],
  );

  const branchOptions = branches.map((b) => ({ value: b.id, label: `${b.code} – ${b.name}` }));
  const filterOption = (input: string, o?: { label: string }) => (o?.label ?? '').toLowerCase().includes(input.toLowerCase());

  return (
    <Page>
      <PageHead title="Lịch nghỉ chi nhánh">Đặt những ngày chi nhánh đóng cửa: Tết, nghỉ lễ, đi du lịch, sửa cửa hàng… Ngày nghỉ thì nhân viên không bị tính vắng và chi nhánh
          không bị báo "chưa gửi dữ liệu". Đặt cho ngày đã qua cũng được: số liệu sẽ được tính lại.</PageHead>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} closable onClose={() => setErr(null)} />}

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={10}>
          <Card title={editing ? 'Sửa ngày nghỉ' : 'Thêm ngày nghỉ'} size="small">
            <Form form={form} layout="vertical" requiredMark={false} initialValues={{ scope: 'all', branchIds: [], reason: '' }}>
              <Form.Item name="scope" label="Chi nhánh">
                <Radio.Group
                  options={[
                    { value: 'all', label: 'Tất cả chi nhánh' },
                    { value: 'some', label: editing ? 'Một chi nhánh' : 'Chọn chi nhánh' },
                  ]}
                />
              </Form.Item>
              {scope === 'some' && (
                <Form.Item
                  name="branchIds"
                  rules={[{ validator: (_, v: number[] | undefined) => (v && v.length ? Promise.resolve() : Promise.reject(new Error('Chọn ít nhất 1 chi nhánh'))) }]}
                >
                  <Select
                    mode="multiple"
                    open={picking} // closes after each choice: left open it covers the days and the button
                    onOpenChange={setPicking}
                    onSelect={() => setPicking(false)}
                    maxCount={editing ? 1 : undefined}
                    showSearch={{ filterOption }}
                    placeholder="Gõ mã hoặc tên chi nhánh"
                    options={branchOptions}
                  />
                </Form.Item>
              )}
              <Form.Item
                name="dates"
                label="Từ ngày – đến ngày"
                extra="Nghỉ 1 ngày: chỉ cần chọn ngày đó rồi bấm ra ngoài."
                rules={[{ required: true, message: 'Chọn ngày nghỉ' }]}
              >
                <DatePicker.RangePicker
                  format={DAY_FORMATS}
                  onCalendarChange={(v) => (half.current = v?.[0] && !v[1] ? v[0] : null)}
                  onOpenChange={(open) => {
                    // Only the first day was chosen: that is a closure of one day.
                    if (!open && half.current) form.setFieldValue('dates', [half.current, half.current]);
                    half.current = null;
                  }}
                  style={{ width: '100%' }} placeholder={['Từ ngày', 'Đến ngày']} />
              </Form.Item>
              <Form.Item
                name="reason"
                label="Lý do"
                rules={[
                  { required: true, whitespace: true, message: 'Nhập lý do, ví dụ: Tết' },
                  { max: MAX_REASON, message: `Tối đa ${MAX_REASON} ký tự` },
                ]}
              >
                <AutoComplete options={REASON_SUGGESTIONS.map((r) => ({ value: r }))} filterOption={(input, o) => foldSearch.filterOption(input, { label: o?.value })} placement="topLeft" placeholder="Ví dụ: Tết, Đi du lịch" maxLength={MAX_REASON} />
              </Form.Item>
              <Space>
                <Button type="primary" loading={saving} onClick={() => void save()}>
                  {editing ? 'Lưu thay đổi' : 'Lưu ngày nghỉ'}
                </Button>
                {editing && <Button onClick={reset}>Huỷ sửa</Button>}
              </Space>
            </Form>
          </Card>
        </Col>

        <Col xs={24} xl={14}>
          <Card
            title="Danh sách ngày nghỉ"
            size="small"
            extra={
              <Space wrap>
                <Segmented<Show>
                  size="small"
                  value={show}
                  onChange={setShow}
                  options={[
                    { value: 'upcoming', label: 'Sắp tới' },
                    { value: 'past', label: 'Đã qua' },
                    { value: 'all', label: 'Tất cả' },
                  ]}
                />
                <Select
                  size="small"
                  allowClear
                  showSearch={{ filterOption }}
                  placeholder="Lọc chi nhánh"
                  style={{ width: 180 }}
                  value={branchFilter ?? undefined}
                  onChange={(v?: number) => setBranchFilter(v ?? null)}
                  options={branchOptions}
                />
              </Space>
            }
          >
            <Table<Closure>
              size="small"
              rowKey="id"
              loading={loading}
              dataSource={shown}
              pagination={shown.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
              locale={{ emptyText: show === 'upcoming' ? 'Chưa có ngày nghỉ sắp tới' : 'Không có ngày nghỉ nào' }}
              rowClassName={(c) => (editing?.id === c.id ? 'ant-table-row-selected' : '')}
              {...phoneRows<Closure>([
                {
                  phone: 'left',
                  title: 'Chi nhánh',
                  key: 'branch',
                  render: (_: unknown, c: Closure) =>
                    c.branch ? (
                      <span>
                        <b>{c.branch.code}</b> <Typography.Text type="secondary">{c.branch.name}</Typography.Text>
                      </span>
                    ) : (
                      <Tag>Tất cả chi nhánh</Tag>
                    ),
                },
                {
                  phone: 'wide',
                  title: 'Ngày',
                  key: 'dates',
                  render: (_: unknown, c: Closure) => {
                    const n = dayCount(c.dateFrom, c.dateTo);
                    return (
                      <span style={{ whiteSpace: 'nowrap' }}>
                        {c.dateFrom === c.dateTo ? fmt(c.dateFrom) : `${fmt(c.dateFrom)} – ${fmt(c.dateTo)}`}
                        <Typography.Text type="secondary"> · {n} ngày</Typography.Text>
                      </span>
                    );
                  },
                },
                { phone: 'wide', title: 'Lý do', dataIndex: 'reason' },
                {
                  phone: 'right',
                  title: '',
                  key: 'actions',
                  align: 'right',
                  render: (_: unknown, c: Closure) => (
                    <Space size="small">
                      <a onClick={() => startEdit(c)}>Sửa</a>
                      <a onClick={() => remove(c)}>Xoá</a>
                    </Space>
                  ),
                },
              ])}
            />
          </Card>
        </Col>
      </Row>
    </Page>
  );
}
