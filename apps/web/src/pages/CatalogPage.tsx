// Chi nhánh, nhân sự: who works where and since when, the branches.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, App, Button, Input, Segmented, Select, Space, Table, Tabs, Tag, Typography } from 'antd';
import { Page, PageHead } from '../look/Look';
import { phoneRows } from '../look/phoneRows';
import { PlusOutlined } from '@ant-design/icons';
import { BranchModal, type BranchTarget } from '../catalog/BranchModal';
import {
  deleteBranch, deleteStaff, filterStaff, fmt, loadBranches, loadStaff, nextText, staffState,
  type Branch, type Staff, type StaffFilter,
} from '../catalog/catalog';
import { StaffModal, type StaffTarget } from '../catalog/StaffModal';
import { foldSearch } from '../text';
import { todoChanged } from '../todo';
import { go } from '../App';
import { mayOpen, useMe } from '../auth/auth';
import { StaffLink } from '../search/staffLink';

type Tab = 'staff' | 'branches';
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

/** `#/catalog?tab=branches` opens that tab. */
function tabFromHash(): Tab {
  const t = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tab');
  return t === 'branches' ? t : 'staff';
}

const Codes = ({ codes }: { codes: { id: number; code: string }[] }) => (
  <Space size={4} wrap>
    {codes.map((c) => <Tag key={c.id} style={{ marginInlineEnd: 0 }}>{c.code}</Tag>)}
  </Space>
);
const Soft = ({ children }: { children: ReactNode }) => <Typography.Text type="secondary">{children}</Typography.Text>;

export function CatalogPage() {
  const { role } = useMe();
  const { message, modal } = App.useApp();
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<StaffFilter>({ text: '', branchId: null, show: 'working' });
  const [staffTarget, setStaffTarget] = useState<StaffTarget | null>(null);
  const [branchTarget, setBranchTarget] = useState<BranchTarget | null>(null);
  const today = vnToday();

  const load = useCallback(async () => {
    try {
      const [s, b] = await Promise.all([loadStaff(), loadBranches()]);
      setStaff(s);
      setBranches(b);
      setErr(null);
      todoChanged();
      // An open edit box shows the new list of other codes.
      setStaffTarget((t) => (t?.staff ? { staff: s.find((x) => x.id === t.staff.id) ?? t.staff } : t));
      setBranchTarget((t) => (t?.branch ? { branch: b.find((x) => x.id === t.branch.id) ?? t.branch } : t));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    if (window.location.hash.includes('?')) history.replaceState(null, '', '#/catalog');
  }, [load]);

  const shown = useMemo(() => filterStaff(staff, filter, today), [staff, filter, today]);
  const left = staff.filter((s) => staffState(s, today) === 'left').length;

  function confirmDelete(what: string, work: () => Promise<unknown>) {
    modal.confirm({
      title: `Xoá ${what}?`,
      content: 'Chỉ xoá khi nhập nhầm. Xoá rồi không lấy lại được.',
      okText: 'Xoá',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await work();
          message.success(`Đã xoá ${what}.`);
        } catch (e) {
          message.error((e as Error).message, 6);
        }
        await load();
      },
    });
  }

  const staffTab = (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <div className="hg-filters" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Input.Search allowClear placeholder="Tìm tên hoặc mã" style={{ width: 220 }} value={filter.text} onChange={(e) => setFilter((f) => ({ ...f, text: e.target.value }))} />
        <Select
          allowClear
          showSearch={foldSearch}
          placeholder="Tất cả chi nhánh"
          style={{ width: 240 }}
          value={filter.branchId ?? undefined}
          onChange={(v?: number) => setFilter((f) => ({ ...f, branchId: v ?? null }))}
          options={branches.map((b) => ({ value: b.id, label: `${b.code} – ${b.name}` }))}
        />
        <Segmented<StaffFilter['show']>
          value={filter.show}
          onChange={(show) => setFilter((f) => ({ ...f, show }))}
          options={[
            { value: 'working', label: `Đang làm (${staff.length - left})` },
            { value: 'left', label: `Đã nghỉ việc (${left})` },
            { value: 'all', label: 'Tất cả' },
          ]}
        />
        <Soft>{shown.length} người</Soft>
        <Button type="primary" icon={<PlusOutlined />} style={{ marginInlineStart: 'auto' }} disabled={!branches.length} onClick={() => setStaffTarget({ staff: null })}>
          Thêm nhân viên
        </Button>
      </div>
      <Table<Staff>
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={shown}
        pagination={{ defaultPageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
        locale={{ emptyText: filter.show !== 'all' && filterStaff(staff, { ...filter, show: 'all' }, today).length ? `Không có ai ở mục này. Người bạn tìm ở mục "${filter.show === 'working' ? 'Đã nghỉ việc' : 'Đang làm'}".` : 'Không có ai khớp' }}
        {...phoneRows<Staff>([
          { phone: 'left', title: 'Mã', dataIndex: 'code', sorter: (a, b) => a.code.localeCompare(b.code) },
          { phone: 'left', title: 'Họ tên', key: 'name', sorter: (a, b) => a.name.localeCompare(b.name, 'vi'), render: (_, s) => <StaffLink id={s.id}>{s.name}</StaffLink> },
          {
            phone: 'left',
            title: 'Chi nhánh',
            key: 'branch',
            sorter: (a, b) => a.branch.code.localeCompare(b.branch.code),
            render: (_, s) => (
              <span title={s.branch.name}>
                <b>{s.branch.code}</b>
                {s.moves[0] && <Soft> · từ {fmt(s.moves[0].date)}, trước đó {s.moves[0].fromBranch}</Soft>}
                {s.next && <div>{nextText(s.next)}</div>}
              </span>
            ),
          },
          {
            phone: 'left',
            title: 'Thời gian làm',
            key: 'days',
            render: (_, s) => {
              const state = staffState(s, today);
              return (
                <Space size={6}>
                  {state === 'left' ? <Tag style={{ marginInlineEnd: 0 }}>Đã nghỉ việc</Tag> : state === 'soon' ? <Tag style={{ marginInlineEnd: 0 }}>Sắp vào làm</Tag> : null}
                  {s.startDate || s.endDate ? (
                    <span>
                      {s.startDate && `từ ${fmt(s.startDate)}`} {s.endDate && `đến hết ${fmt(s.endDate)}`}
                    </span>
                  ) : (
                    <Soft>chưa nhập ngày</Soft>
                  )}
                </Space>
              );
            },
          },
          { phone: ['wide', 'Mã khác'], title: 'Mã khác', key: 'aliases', render: (_, s) => s.aliases.length > 0 && <Codes codes={s.aliases} /> },
          {
            title: '',
            key: 'act',
            phone: 'right',
            align: 'right',
            render: (_, s) => (
              <Space>
                <a onClick={() => setStaffTarget({ staff: s })}>Sửa</a>
                {s.canDelete && <a onClick={() => confirmDelete(`${s.code} – ${s.name}`, () => deleteStaff(s.id))}>Xoá</a>}
              </Space>
            ),
          },
        ])}
      />
    </Space>
  );

  const branchTab = (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {mayOpen(role, 'sources') && <a onClick={() => go('sources', 'folders=1')}>Thư mục ảnh Google Drive của từng chi nhánh ›</a>}
        <Button type="primary" icon={<PlusOutlined />} style={{ marginInlineStart: 'auto' }} onClick={() => setBranchTarget({ branch: null })}>
          Thêm chi nhánh
        </Button>
      </div>
      <Table<Branch>
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={branches}
        pagination={false}
        {...phoneRows<Branch>([
          { phone: 'left', title: 'Mã', dataIndex: 'code', render: (v: string) => <b>{v}</b> },
          { phone: 'left', title: 'Tên', dataIndex: 'name' },
          {
            phone: 'right',
            title: 'Đang làm',
            key: 'n',
            align: 'right',
            sorter: (a, b) => a.staffCount - b.staffCount,
            render: (_, b) => (
              <a
                title="Xem danh sách nhân viên"
                onClick={() => {
                  setFilter({ text: '', branchId: b.id, show: 'working' });
                  setTab('staff');
                }}
              >
                {b.staffCount} người
              </a>
            ),
          },
          { phone: ['wide', 'Chấm công mới nhất'], title: 'Chấm công mới nhất', key: 'last', render: (_, b) => (b.lastDay ? fmt(b.lastDay) : <Soft>chưa nhận</Soft>) },
          { phone: ['wide', 'Mã khác'], title: 'Mã khác', key: 'aliases', render: (_, b) => b.aliases.length > 0 && <Codes codes={b.aliases} /> },
          {
            title: '',
            key: 'act',
            phone: 'right',
            align: 'right',
            render: (_, b) => (
              <Space>
                <a onClick={() => setBranchTarget({ branch: b })}>Sửa</a>
                {b.canDelete && <a onClick={() => confirmDelete(`${b.code} – ${b.name}`, () => deleteBranch(b.id))}>Xoá</a>}
              </Space>
            ),
          },
        ])}
      />
    </Space>
  );

  return (
    <Page>
      <PageHead title="Chi nhánh, nhân sự">Ai làm ở chi nhánh nào, từ ngày nào. Người mới chỉ bị tính vắng từ ngày bắt đầu làm; người nghỉ việc thôi bị tính vắng sau ngày làm cuối.</PageHead>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}
      <Tabs
        activeKey={tab}
        onChange={(k) => setTab(k as Tab)}
        items={[
          { key: 'staff', label: 'Nhân sự', children: staffTab },
          { key: 'branches', label: `Chi nhánh${branches.length ? ` (${branches.length})` : ''}`, children: branchTab },
        ]}
      />

      {staffTarget && (
        <StaffModal
          key={staffTarget.staff?.id ?? 'new'}
          target={staffTarget}
          branches={branches}
          today={today}
          onClose={() => setStaffTarget(null)}
          onSaved={(close) => {
            if (close) setStaffTarget(null);
            void load();
          }}
        />
      )}
      {branchTarget && (
        <BranchModal
          key={branchTarget.branch?.id ?? 'new'}
          target={branchTarget}
          onClose={() => setBranchTarget(null)}
          onSaved={(close) => {
            if (close) setBranchTarget(null);
            void load();
          }}
        />
      )}
    </Page>
  );
}
