// Add or edit one person. Mounted once per person, so the form always starts from that person's values.
import { useState } from 'react';
import { Alert, App, Button, DatePicker, Form, Input, Modal, Radio, Select, Space, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { cancelMove, createStaff, fmt, isTempCode, nextText, rebuildError, retryText, updateStaff, type Branch, type Staff } from './catalog';
import { OtherCodes } from './OtherCodes';
import { foldSearch, DAY_FORMATS } from '../text';

export type StaffTarget = { staff: Staff } | { staff: null; code?: string; branchId?: number; startDate?: string | null };
type Values = { code: string; name: string; branchId: number; move: 'date' | 'mistake'; moveDate: Dayjs; startDate: Dayjs | null; endDate: Dayjs | null };

const D = 'YYYY-MM-DD';
const day = (d: string | null | undefined) => (d ? dayjs(d) : null);
const out = (d: Dayjs | null | undefined) => d?.format(D) ?? null;

export function StaffModal({ target, branches, today, onClose, onSaved }: { target: StaffTarget; branches: Branch[]; today: string; onClose: () => void; onSaved: (close: boolean) => void }) {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [saving, setSaving] = useState(false);
  const old = target.staff;
  const branchId = Form.useWatch('branchId', form);
  const move = Form.useWatch('move', form);
  const moveDate = out(Form.useWatch('moveDate', form));
  const ahead = moveDate !== null && moveDate > today;
  const moving = old !== null && branchId !== undefined && branchId !== old.branch.id;

  async function save() {
    const v = await form.validateFields();
    const body = { name: v.name, branchId: v.branchId, startDate: out(v.startDate), endDate: out(v.endDate) };
    setSaving(true);
    try {
      const res = old
        ? { ...(await updateStaff(old.id, { ...body, moveDate: moving && v.move === 'date' ? out(v.moveDate) : null, ...(isTempCode(old.code) && { code: v.code }) })), retry: undefined }
        : await createStaff({ ...body, code: v.code });
      const failed = rebuildError(res.rebuilt, res.retry?.summary);
      if (failed) message.warning(`Đã lưu, nhưng chưa tính lại được số liệu: ${failed}`, 8);
      else message.success([`Đã lưu ${v.name.trim()}.`, moving && v.move === 'date' && ahead && `Từ ${fmt(moveDate)} mới chuyển, trước đó vẫn tính ở ${old.branch.code}.`, res.retry && retryText(res.retry), res.rebuilt && 'Đã tính lại chấm công.'].filter(Boolean).join(' '), 5);
      onSaved(true);
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setSaving(false);
    }
  }

  const cancel = (s: Staff) =>
    modal.confirm({
      title: 'Huỷ lịch chuyển chi nhánh?',
      content: `${s.name} sẽ tiếp tục ở ${s.branch.code}.`,
      okText: 'Huỷ lịch chuyển',
      cancelText: 'Giữ lịch',
      onOk: async () => {
        try {
          await cancelMove(s.id);
          message.success(`Đã huỷ lịch chuyển. ${s.name} vẫn ở ${s.branch.code}.`, 5);
          onSaved(true);
        } catch (e) {
          message.error((e as Error).message, 6);
        }
      },
    });

  return (
    <Modal
      open
      title={old ? `Sửa ${old.code} – ${old.name}` : 'Thêm nhân viên'}
      okText="Lưu"
      cancelText="Huỷ"
      confirmLoading={saving}
      onOk={() => void save()}
      onCancel={onClose}
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        initialValues={
          old
            ? { code: old.code, name: old.name, branchId: old.branch.id, startDate: day(old.startDate), endDate: day(old.endDate), move: 'date' } // no moveDate: a day filled in by itself gets saved without a look
            : { code: target.code, branchId: target.branchId, startDate: day(target.startDate ?? today) }
        }
      >
        {(!old || isTempCode(old.code)) && (
          <Form.Item name="code" label="Mã nhân viên" extra={old ? 'Đây là mã tạm. Khi có mã thật thì nhập vào đây, đổi được một lần.' : 'Đúng như mã trên máy chấm công. Lưu xong không đổi được.'} rules={[{ required: true, whitespace: true, message: 'Nhập mã nhân viên' }]}>
            <Input maxLength={30} placeholder="Ví dụ: NV180" disabled={!old && target.code !== undefined} />
          </Form.Item>
        )}
        <Form.Item name="name" label="Họ tên" rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}>
          <Input maxLength={120} />
        </Form.Item>
        <Form.Item name="branchId" label="Chi nhánh" rules={[{ required: true, message: 'Chọn chi nhánh' }]}>
          <Select
            disabled={!!old?.next}
            showSearch={foldSearch}
            placeholder="Gõ mã hoặc tên chi nhánh"
            options={branches.map((b) => ({ value: b.id, label: `${b.code} – ${b.name}` }))}
          />
        </Form.Item>
        {old?.next && <Alert type="info" style={{ marginBottom: 24 }} title={nextText(old.next)} description={`Tới hết ngày ${fmt(dayjs(old.next.date).subtract(1, 'day').format(D))} vẫn tính ở ${old.branch.code}.`} action={<Button size="small" onClick={() => cancel(old)}>Huỷ lịch chuyển</Button>} />}
        {moving && (
          <Alert
            type="info"
            style={{ marginBottom: 24 }}
            title="Đổi chi nhánh"
            description={
              <>
                <Form.Item name="move" noStyle>
                  <Radio.Group
                    options={[
                      { value: 'date', label: `Chuyển từ ${old.branch.code}: những ngày trước vẫn tính cho ${old.branch.code}` },
                      { value: 'mistake', label: 'Trước đây nhập sai: sửa cho tất cả các ngày' },
                    ]}
                  />
                </Form.Item>
                {move === 'date' && (
                  <Form.Item name="moveDate" label="Ngày đầu tiên ở chi nhánh mới" extra={ahead ? `Tới hết ngày ${fmt(dayjs(moveDate).subtract(1, 'day').format(D))} vẫn tính ở ${old.branch.code}.` : 'Chọn được cả ngày sắp tới.'} style={{ margin: '12px 0 0' }} rules={[{ required: true, message: 'Chọn ngày' }]}>
                    <DatePicker format={DAY_FORMATS} placeholder="Chọn ngày" maxDate={dayjs(today).add(1, 'year')} presets={[{ label: 'Hôm nay', value: dayjs(today) }, { label: 'Ngày mai', value: dayjs(today).add(1, 'day') }]} />
                  </Form.Item>
                )}
              </>
            }
          />
        )}
        <Space size={16} wrap align="start">
          <Form.Item name="startDate" label="Ngày bắt đầu làm" extra="Trước ngày này không bị tính vắng">
            <DatePicker format={DAY_FORMATS} placeholder="Không rõ" />
          </Form.Item>
          <Form.Item
            name="endDate"
            label="Ngày làm cuối"
            extra="Để trống nếu còn đang làm"
            dependencies={['startDate']}
            rules={[({ getFieldValue }) => ({
              validator: (_, v: Dayjs | null) => {
                const start = getFieldValue('startDate') as Dayjs | null;
                return v && start && v.isBefore(start, 'day') ? Promise.reject(new Error('Phải từ ngày bắt đầu trở đi')) : Promise.resolve();
              },
            })]}
          >
            <DatePicker format={DAY_FORMATS} placeholder="Còn đang làm" />
          </Form.Item>
        </Space>
      </Form>
      {old && old.moves.length > 0 && (
        <Typography.Paragraph type="secondary">
          Đã chuyển chi nhánh: {old.moves.map((m) => `rời ${m.fromBranch} ngày ${fmt(m.date)}`).join(', ')}.
        </Typography.Paragraph>
      )}
      {old && <OtherCodes kind="staff" targetId={old.id} codes={old.aliases} onChanged={() => onSaved(false)} />}
    </Modal>
  );
}
