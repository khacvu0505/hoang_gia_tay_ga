// What was already settled: rows left out (may be opened again), rows corrected, and the words the app remembers.
import { useCallback, useEffect, useState } from 'react';
import { Alert, App, Button, Drawer, Grid, Popconfirm, Segmented, Space, Tag, Typography } from 'antd';
import { api } from '../api';
import { useMe } from '../auth/auth';
import type { ErrorRow } from './FixRowModal';
import { forgetWord, type KnownWord } from './questions';
import { RowsTable } from './RowsTable';

type View = 'ignored' | 'fixed';

export function DoneRows({ open, known, onClose, onChanged }: { open: boolean; known: KnownWord[]; onClose: () => void; onChanged: () => Promise<void> }) {
  const owner = useMe().role === 'owner';
  const wide = Grid.useBreakpoint().md;
  const { message } = App.useApp();
  const [view, setView] = useState<View>('ignored');
  const [rows, setRows] = useState<ErrorRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<ErrorRow[]>(`/errors?kind=attendance&status=${view}`)
        .then((r) => {
          setRows(r);
          setErr(null);
        })
        .catch((e: Error) => setErr(e.message)),
    [view],
  );
  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  async function run(work: () => Promise<unknown>, done: string) {
    try {
      await work();
      message.success(done);
    } catch (e) {
      message.error((e as Error).message, 6);
    }
    await Promise.all([load(), onChanged()]);
  }

  return (
    <Drawer open={open} onClose={onClose} size={wide ? 760 : '100%'} title="Dòng đã xử lý">
      <Space orientation="vertical" size={16} style={{ width: '100%' }}>
        <Segmented<View>
          value={view}
          onChange={(v) => {
            setRows(null);
            setView(v);
          }}
          options={[
            { value: 'ignored', label: 'Đã bỏ qua' },
            { value: 'fixed', label: 'Đã sửa' },
          ]}
        />
        {err ? (
          <Alert type="error" showIcon title={`Không tải được: ${err}`} />
        ) : (
          <RowsTable
            rows={rows ?? []}
            loading={!rows}
            actions={(r) =>
              r.status === 'ignored' && r.reason !== 'duplicate' && r.reason !== 'other_branch' ? ( // nothing to answer in those
                <Button type="link" size="small" onClick={() => void run(() => api(`/errors/${r.id}`, { method: 'PATCH', json: { status: 'open' } }), 'Đã mở lại.')}>
                  Mở lại
                </Button>
              ) : null
            }
          />
        )}
        {/* Forgetting a word changes how every store's files are read. */}
        {owner && known.length > 0 && (
          <Space wrap size={8}>
            <Typography.Text type="secondary">Chữ đã nhớ:</Typography.Text>
            {known.map((k) => (
              <Popconfirm
                key={k.word}
                title={`Quên ${k.word}?`}
                description="Lượt chấm đã nhận vẫn giữ. Lần sau hệ thống sẽ hỏi lại."
                okText="Quên"
                cancelText="Huỷ"
                onConfirm={() => run(() => forgetWord(k.word), `Đã quên ${k.word}.`)}
              >
                <Tag closable onClose={(e) => e.preventDefault()} style={{ marginInlineEnd: 0, cursor: 'pointer' }}>
                  {k.word} = {k.type === 'in' ? 'Vào' : 'Ra'}
                </Tag>
              </Popconfirm>
            ))}
          </Space>
        )}
      </Space>
    </Drawer>
  );
}
