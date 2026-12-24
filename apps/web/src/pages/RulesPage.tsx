import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Form,
  InputNumber,
  Row,
  Select,
  Space,
  Table,
  Tag,
  TimePicker,
  Typography,
} from 'antd';
import { Page, PageHead } from '../look/Look';
import dayjs, { type Dayjs } from 'dayjs';
import { api } from '../api';
import { go } from '../App';
import { ruleExample } from '../rules/ruleText';
import { ruleStartPresets } from '../dashboard/datePresets';

type Rule = {
  id: number;
  branchId: number | null;
  branch: { code: string; name: string } | null;
  lateAfter: string;
  graceMin: number;
  earlyBefore: string;
  validFrom: string;
  validTo: string | null;
};
type Branch = { id: number; code: string; name: string; staffCount: number };
type Counts = { late: number; absent: number; early: number; lateMin: number };
type Preview = { range: { from: string; to: string } | null; now: Counts | null; after: Counts | null };
type Saved = { ruleId: number; rebuilt: { from: string; to: string } | null };
type FormValues = { scope: 'all' | number; lateAfter: Dayjs; graceMin: number; earlyBefore: Dayjs; validFrom?: Dayjs };

const D = 'YYYY-MM-DD';
const TIME = ['HH:mm', 'H:mm']; // shown as 07:45; a typed 7:45 counts too
const fmt = (d: string) => dayjs(d).format('DD/MM/YYYY');

/** Leaving the box keeps the time, but nothing on a phone says so. */
const timeDone = () => (
  <Button type="primary" size="small" block style={{ margin: '6px 0' }} onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>
    Xong
  </Button>
);

export function RulesPage() {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const [rules, setRules] = useState<Rule[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [dataFrom, setDataFrom] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<'preview' | 'save' | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const scope = Form.useWatch('scope', form);
  const watched = Form.useWatch([], form);

  const load = useCallback(async () => {
    const [r, b, meta] = await Promise.all([
      api<Rule[]>('/rules'),
      api<Branch[]>('/branches'),
      api<{ firstDate: string } | null>('/dashboard/meta'),
    ]);
    setRules(r);
    setBranches(b);
    setDataFrom(meta?.firstDate ?? null);
  }, []);

  useEffect(() => {
    load().catch((e: Error) => setErr(e.message));
  }, [load]);

  // The version in use now for a scope ("all" or a branch id).
  const openRule = useCallback(
    (s: 'all' | number | undefined) => rules.find((r) => r.validTo === null && r.branchId === (s === 'all' || s === undefined ? null : s)),
    [rules],
  );
  const minStart = (s: 'all' | number | undefined) => openRule(s)?.validFrom ?? null;

  // Fill the form from the rule in use for the chosen scope (a branch without its own rule starts from the global one).
  const fill = useCallback(
    (s: 'all' | number) => {
      const r = openRule(s) ?? openRule('all');
      form.setFieldsValue({
        scope: s,
        lateAfter: dayjs(`2000-01-01T${r?.lateAfter ?? '07:30'}`),
        graceMin: r?.graceMin ?? 0,
        earlyBefore: dayjs(`2000-01-01T${r?.earlyBefore ?? '17:30'}`),
        validFrom: undefined, // chosen every time: a day in the past changes numbers people have seen
      });
      setPreview(null);
    },
    [openRule, form],
  );

  useEffect(() => {
    if (rules.length && !form.getFieldValue('scope')) fill('all');
  }, [rules, fill, form]);

  useEffect(() => setPreview(null), [watched]); // any change makes the old preview wrong

  const body = (v: FormValues) => ({
    branchId: v.scope === 'all' ? null : v.scope,
    lateAfter: v.lateAfter.format('HH:mm'),
    graceMin: v.graceMin ?? 0,
    earlyBefore: v.earlyBefore.format('HH:mm'),
    validFrom: v.validFrom!.format(D), // required in the form
  });

  async function runPreview() {
    const v = await form.validateFields();
    setBusy('preview');
    setErr(null);
    try {
      setPreview(await api<Preview>('/rules/preview', { method: 'POST', json: body(v) }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    const v = await form.validateFields();
    const b = body(v);
    const scopeName = b.branchId === null ? 'tất cả chi nhánh' : (branches.find((x) => x.id === b.branchId)?.code ?? '');
    modal.confirm({
      title: 'Lưu quy tắc mới?',
      content: `Áp dụng cho ${scopeName} từ ngày ${fmt(b.validFrom)}. Số liệu từ ngày này sẽ được tính lại; các ngày trước giữ quy tắc cũ.`,
      okText: 'Lưu và tính lại',
      cancelText: 'Huỷ',
      onOk: async () => {
        setBusy('save');
        try {
          const res = await api<Saved>('/rules', { method: 'POST', json: b });
          message.success(
            res.rebuilt ? `Đã lưu. Đã tính lại từ ${fmt(res.rebuilt.from)} đến ${fmt(res.rebuilt.to)}.` : 'Đã lưu. Chưa có dữ liệu để tính lại.',
            5,
          );
          await load();
          setPreview(null);
        } catch (e) {
          message.error((e as Error).message);
        } finally {
          setBusy(null);
        }
      },
    });
  }

  const drop = (r: Rule) =>
    modal.confirm({
      title: 'Xoá quy tắc sắp tới?',
      content: `Quy tắc từ ngày ${fmt(r.validFrom)} của ${r.branch?.code ?? 'tất cả chi nhánh'} sẽ không áp dụng nữa. ${rules.some((x) => x.branchId === r.branchId && x.id !== r.id) ? 'Quy tắc trước đó dùng tiếp.' : 'Chi nhánh dùng tiếp quy tắc chung.'}`,
      okText: 'Xoá',
      okButtonProps: { danger: true },
      cancelText: 'Giữ lại',
      onOk: async () => {
        try {
          await api(`/rules/${r.id}`, { method: 'DELETE' });
          message.success(`Đã xoá quy tắc từ ngày ${fmt(r.validFrom)}.`, 5);
          await load();
          form.setFieldValue('validFrom', undefined); // the earliest day may be another one now
        } catch (e) {
          message.error((e as Error).message);
        }
      },
    });

  const today = dayjs().format(D);
  const current = useMemo(() => rules.filter((r) => r.validFrom <= today && (r.validTo === null || r.validTo >= today)), [rules, today]);
  const later = useMemo(() => rules.filter((r) => r.validFrom > today), [rules, today]);
  const example =
    watched?.lateAfter && watched.earlyBefore
      ? ruleExample(watched.lateAfter.format('HH:mm'), watched.graceMin ?? 0, watched.earlyBefore.format('HH:mm'))
      : null;
  const ms = minStart(scope);

  return (
    <Page>
      <PageHead title="Quy tắc chấm công">Vào sau mấy giờ là trễ, ra trước mấy giờ là về sớm. Quy tắc mới tính từ ngày bạn chọn, các ngày trước đó giữ nguyên. Chi nhánh có quy tắc riêng thì theo quy tắc riêng.</PageHead>
      {err && <Alert type="error" showIcon title={err} closable onClose={() => setErr(null)} />}

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card title="Đổi quy tắc" size="small">
            <Form form={form} layout="vertical" requiredMark={false}>
              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <Form.Item name="scope" label="Áp dụng cho">
                    <Select
                      onChange={(v) => fill(v)}
                      options={[
                        { value: 'all', label: 'Tất cả chi nhánh' },
                        ...branches.map((b) => ({ value: b.id, label: `${b.code} – ${b.name}${openRule(b.id) ? ' (có quy tắc riêng)' : ''}` })),
                      ]}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="validFrom"
                    label="Tính từ ngày"
                    rules={[{ required: true, message: 'Chọn ngày bắt đầu' }]}
                    extra={ms ? `Sớm nhất là ${fmt(ms)}` : undefined}
                  >
                    <DatePicker
                      format="DD/MM/YYYY"
                      placeholder="Chọn ngày"
                      style={{ width: '100%' }}
                      allowClear={false}
                      disabledDate={(d) => !!ms && d.isBefore(ms, 'day')}
                      presets={ruleStartPresets({ dataFrom, minStart: ms, today: dayjs() })}
                    />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={8}>
                  <Form.Item name="lateAfter" label="Trễ nếu vào sau" rules={[{ required: true, message: 'Chọn giờ' }]}>
                    <TimePicker format={TIME} needConfirm={false} allowClear={false} showNow={false} renderExtraFooter={timeDone} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={8}>
                  <Form.Item name="graceMin" label="Cho phép trễ thêm">
                    <InputNumber min={0} max={120} precision={0} suffix="phút" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="earlyBefore"
                    label="Về sớm nếu ra trước"
                    dependencies={['lateAfter']}
                    rules={[
                      { required: true, message: 'Chọn giờ' },
                      ({ getFieldValue }) => ({
                        validator: (_, v: Dayjs | undefined) =>
                          !v || !getFieldValue('lateAfter') || v.format('HH:mm') > (getFieldValue('lateAfter') as Dayjs).format('HH:mm')
                            ? Promise.resolve()
                            : Promise.reject(new Error('Phải sau giờ vào')),
                      }),
                    ]}
                  >
                    <TimePicker format={TIME} needConfirm={false} allowClear={false} showNow={false} renderExtraFooter={timeDone} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
            </Form>
            {example && (
              <Typography.Paragraph type="secondary" style={{ marginTop: -4 }}>
                {example}
              </Typography.Paragraph>
            )}
            <Space wrap>
              <Button onClick={runPreview} loading={busy === 'preview'}>
                Xem trước
              </Button>
              <Button type="primary" onClick={save} loading={busy === 'save'}>
                Lưu và tính lại
              </Button>
            </Space>

            {preview && (
              <div style={{ marginTop: 16 }}>
                {!preview.range || !preview.now || !preview.after ? (
                  <Alert type="info" showIcon title="Chưa có dữ liệu từ ngày này, nên số liệu chưa thay đổi." />
                ) : (
                  <Descriptions
                    size="small"
                    bordered
                    column={1}
                    title={`Nếu lưu: số liệu ${fmt(preview.range.from)} → ${fmt(preview.range.to)} sẽ thành`}
                    items={(
                      [
                        ['Lượt đi trễ', 'late', ''],
                        ['Tổng phút trễ', 'lateMin', ' phút'],
                        ['Lượt về sớm', 'early', ''],
                        ['Lượt vắng', 'absent', ''],
                      ] as const
                    ).map(([label, k, unit]) => ({
                      key: k,
                      label,
                      children: <Change from={preview.now![k]} to={preview.after![k]} unit={unit} />,
                    }))}
                  />
                )}
              </div>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={10}>
          <Card title="Đang áp dụng" size="small" style={{ height: '100%' }}>
            {current.length === 0 ? (
              <Typography.Text type="secondary">Chưa có quy tắc.</Typography.Text>
            ) : (
              <Space orientation="vertical" style={{ width: '100%' }}>
                {current.map((r) => (
                  <div key={r.id}>
                    <Typography.Text strong>{r.branch ? `${r.branch.code} – ${r.branch.name}` : 'Tất cả chi nhánh'}</Typography.Text>
                    <div>
                      Trễ sau <b>{r.lateAfter}</b>
                      {r.graceMin ? ` (+${r.graceMin} phút cho phép)` : ''} · Về sớm trước <b>{r.earlyBefore}</b>
                    </div>
                    <Typography.Text type="secondary">Từ {fmt(r.validFrom)}</Typography.Text>
                    {later
                      .filter((l) => l.branchId === r.branchId)
                      .map((l) => (
                        <div key={l.id}>
                          Từ <b>{fmt(l.validFrom)}</b>: trễ sau <b>{l.lateAfter}</b>
                          {l.graceMin ? ` (+${l.graceMin} phút cho phép)` : ''}, về sớm trước <b>{l.earlyBefore}</b> · <a onClick={() => drop(l)}>Xoá</a>
                        </div>
                      ))}
                  </div>
                ))}
              </Space>
            )}
            {later
              .filter((l) => !current.some((r) => r.branchId === l.branchId)) // a branch's first own rule, not started yet
              .map((l) => (
                <div key={l.id} style={{ marginTop: 8 }}>
                  <Typography.Text strong>{l.branch ? `${l.branch.code} – ${l.branch.name}` : 'Tất cả chi nhánh'}</Typography.Text>
                  <div>
                    Từ <b>{fmt(l.validFrom)}</b>: trễ sau <b>{l.lateAfter}</b>
                    {l.graceMin ? ` (+${l.graceMin} phút cho phép)` : ''}, về sớm trước <b>{l.earlyBefore}</b> · <a onClick={() => drop(l)}>Xoá</a>
                  </div>
                </div>
              ))}
            <Typography.Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 0 }}>
              Sau khi lưu, mở <a onClick={() => go('attendance')}>Chấm công</a> để xem số liệu mới.
            </Typography.Paragraph>
          </Card>
        </Col>
      </Row>

      <Card title="Các lần đổi quy tắc" size="small">
        <Table
          size="small"
          rowKey="id"
          dataSource={rules}
          pagination={false}
          scroll={{ x: true }}
          columns={[
            { title: 'Áp dụng cho', key: 's', render: (_: unknown, r: Rule) => (r.branch ? r.branch.code : 'Tất cả') },
            { title: 'Trễ sau', dataIndex: 'lateAfter' },
            { title: 'Cho phép', dataIndex: 'graceMin', render: (v: number) => `${v} phút` },
            { title: 'Về sớm trước', dataIndex: 'earlyBefore' },
            { title: 'Từ ngày', dataIndex: 'validFrom', render: fmt },
            { title: 'Đến ngày', dataIndex: 'validTo', render: (v: string | null) => (v ? fmt(v) : '—') },
            {
              title: '',
              key: 'st',
              render: (_: unknown, r: Rule) => (later.includes(r) ? <Space size={8}><Tag style={{ marginInlineEnd: 0 }}>Sắp tới</Tag><a onClick={() => drop(r)}>Xoá</a></Space> : <Tag>{current.includes(r) ? 'Đang dùng' : 'Cũ'}</Tag>),
            },
          ]}
        />
      </Card>
    </Page>
  );
}

function Change({ from, to, unit }: { from: number; to: number; unit: string }) {
  const d = to - from;
  return (
    <span>
      {from}
      {unit} → <b>{to}</b>
      {unit}{' '}
      <Typography.Text type={d > 0 ? 'danger' : d < 0 ? 'success' : 'secondary'}>
        ({d === 0 ? 'không đổi' : `${d > 0 ? '+' : ''}${d}`})
      </Typography.Text>
    </span>
  );
}
