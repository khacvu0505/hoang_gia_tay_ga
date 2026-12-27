// A table on a phone: each row is a small block with every value in view, instead of columns behind a sideways scroll.
// From 768 px on it is the normal table. The rules are in look/look.css (.hg-rows).
import type { ColumnType } from 'antd/es/table';

/** Left, right, the whole width under both, or not shown. */
type Place = 'left' | 'right' | 'wide' | 'none';
/** With a second text: written before the value, because the column heads are gone on a phone. */
export type PhoneColumn<T> = ColumnType<T> & { phone: Place | [Place, string] };

/** `<Table {...phoneRows<Row>([...])} />`. An empty cell takes no room. */
export function phoneRows<T>(columns: PhoneColumn<T>[]): { className: string; columns: ColumnType<T>[] } {
  return {
    className: 'hg-rows',
    columns: columns.map(({ phone, ...column }) => {
      const [place, name] = typeof phone === 'string' ? [phone] : phone;
      const { onCell } = column;
      return {
        ...column,
        className: [column.className, `ph-${place}`].filter(Boolean).join(' '),
        ...(name === undefined ? {} : { onCell: (row: T, i?: number) => ({ ...onCell?.(row, i), 'data-name': name }) }),
      };
    }),
  };
}
