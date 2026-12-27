import { Button } from 'antd';

/** The newest rows; the rest opens with one click, so that the hóa đơn below stay near. */
export const ROWS = 7;
export const Fold = ({ all, open, onOpen, name }: { all: number; open: boolean; onOpen: (open: boolean) => void; name: string }) =>
  all <= ROWS ? null : (
    <Button type="link" aria-expanded={open} style={{ paddingInline: 8, marginTop: 4 }} onClick={() => onOpen(!open)}>
      {open ? 'Thu gọn' : `Xem đủ ${all} ${name}`}
    </Button>
  );
