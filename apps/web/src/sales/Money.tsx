import { moneyParts } from './sales';

/** Big number with a small unit. */
export function Money({ v, unitOf }: { v: number; unitOf?: number }) {
  // While it counts up the unit is already the last one: "0,31 tỷ", never "310 tr" that turns into tỷ.
  const unit = moneyParts(unitOf ?? v)[1];
  const amount = unit === 'tỷ' ? (v / 1e9).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (v / 1e6).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <>
      {amount}
      <small>{unit}</small>
    </>
  );
}
