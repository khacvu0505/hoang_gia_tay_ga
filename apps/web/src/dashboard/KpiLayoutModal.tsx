// "Chỉnh bố cục": tick the cards to show, drag the handle (⠿) to reorder, or use ↑ ↓. Saved in this browser.
// Drag works with a mouse, a finger (hold briefly) and the keyboard (focus ⠿, Space, arrows, Space).
import { useEffect, useState, type ReactNode } from 'react';
import { Button, Checkbox, Modal, Space, theme, Typography } from 'antd';
import { HolderOutlined } from '@ant-design/icons';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DEFAULT_KPI_KEYS, KPIS } from './kpis';
import { move, moveTo, toggle } from './kpiLayout';

type Props = { open: boolean; value: string[]; onCancel: () => void; onSave: (keys: string[]) => void };

export function KpiLayoutModal({ open, value, onCancel, onSave }: Props) {
  const { token } = theme.useToken();
  const [keys, setKeys] = useState(value);
  useEffect(() => {
    if (open) setKeys(value); // start from what is on screen every time it opens
  }, [open, value]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), // a click on ⠿ is not a drag
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }), // a swipe still scrolls
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over) setKeys((k) => moveTo(k, String(active.id), String(over.id)));
  };

  const hidden = KPIS.map((k) => k.key).filter((k) => !keys.includes(k));
  const title = (key: string) => KPIS.find((k) => k.key === key)!.title;

  return (
    <Modal
      title="Chỉnh bố cục thẻ số liệu"
      open={open}
      onCancel={onCancel}
      onOk={() => onSave(keys)}
      okText="Lưu"
      cancelText="Huỷ"
      destroyOnHidden
      footer={(_, { OkBtn, CancelBtn }) => (
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Button onClick={() => setKeys([...DEFAULT_KPI_KEYS])}>Về mặc định</Button>
          <Space>
            <CancelBtn />
            <OkBtn />
          </Space>
        </div>
      )}
    >
      <Typography.Paragraph type="secondary">
        Kéo <HolderOutlined /> để đổi thứ tự, bỏ chọn để ẩn thẻ. Lưu trên trình duyệt này (khi có đăng nhập sẽ lưu theo tài khoản).
      </Typography.Paragraph>

      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Đang hiện ({keys.length})
      </Typography.Text>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={keys} strategy={verticalListSortingStrategy}>
          {keys.map((key, i) => (
            <SortableRow key={key} id={key}>
              {(handle) => (
                <>
                  {handle}
                  <Checkbox checked disabled={keys.length === 1} onChange={() => setKeys((k) => toggle(k, key))} style={{ flex: 1 }}>
                    {title(key)}
                  </Checkbox>
                  <Space size={2}>
                    <Button
                      size="small"
                      type="text"
                      aria-label={`Đưa ${title(key)} lên`}
                      disabled={i === 0}
                      onClick={() => setKeys((k) => move(k, key, -1))}
                    >
                      ↑
                    </Button>
                    <Button
                      size="small"
                      type="text"
                      aria-label={`Đưa ${title(key)} xuống`}
                      disabled={i === keys.length - 1}
                      onClick={() => setKeys((k) => move(k, key, 1))}
                    >
                      ↓
                    </Button>
                  </Space>
                </>
              )}
            </SortableRow>
          ))}
        </SortableContext>
      </DndContext>

      {hidden.length > 0 && (
        <>
          <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 16 }}>
            Đang ẩn ({hidden.length})
          </Typography.Text>
          {hidden.map((key) => (
            <div key={key} style={{ padding: '6px 0 6px 30px', borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
              <Checkbox checked={false} onChange={() => setKeys((k) => toggle(k, key))}>
                <span style={{ color: token.colorTextTertiary }}>{title(key)}</span>
              </Checkbox>
            </div>
          ))}
        </>
      )}
    </Modal>
  );
}

/** One draggable row. The ⠿ handle is the only drag start, so the checkbox and buttons still click normally. */
function SortableRow({ id, children }: { id: string; children: (handle: ReactNode) => ReactNode }) {
  const { token } = theme.useToken();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 0',
        borderBottom: `1px solid ${token.colorBorderSecondary}`,
        background: isDragging ? token.colorFillSecondary : undefined,
        borderRadius: isDragging ? token.borderRadius : undefined,
        position: 'relative',
        zIndex: isDragging ? 1 : undefined,
        transform: CSS.Translate.toString(transform),
        transition,
      }}
    >
      {children(
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          type="button"
          aria-label="Kéo để đổi thứ tự"
          style={{
            all: 'unset',
            cursor: isDragging ? 'grabbing' : 'grab',
            touchAction: 'none',
            padding: '2px 4px',
            color: token.colorTextTertiary,
            lineHeight: 1,
          }}
        >
          <HolderOutlined />
        </button>,
      )}
    </div>
  );
}
