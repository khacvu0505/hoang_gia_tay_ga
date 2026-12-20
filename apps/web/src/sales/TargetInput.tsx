// One target in millions (tr) for the Chỉ tiêu KPI tables (per month and Mức mặc định).
import { useState } from 'react';
import { InputNumber, theme } from 'antd';
import { money } from './sampleSales';

const TR = 1_000_000;

/** Target in millions; saves on Enter or blur, only when the value changed and is above 0. */
export function TargetInput({ value, disabled, onSave }: { value: number; disabled: boolean; onSave: (vnd: number) => void }) {
  const [draft, setDraft] = useState<number | null>(value / TR);
  const save = () => {
    if (draft !== null && draft > 0 && Math.round(draft * TR) !== value) onSave(draft * TR);
    else setDraft(value / TR); // empty, ≤ 0 or unchanged: put the old value back
  };
  return (
    <InputNumber<number>
      size="small"
      step={10}
      precision={1}
      value={draft}
      disabled={disabled}
      onChange={setDraft}
      onBlur={save}
      onPressEnter={save}
      decimalSeparator=","
      suffix="tr"
      style={{ width: 140 }}
    />
  );
}

/** Quick-adjust preview next to a target: "→ 319 tr" (green up, red down); nothing when there is no change. */
export function ScaledPreview({ from, to }: { from: number; to: number | undefined }) {
  const { token } = theme.useToken();
  if (to === undefined || to === from) return null;
  return (
    <span style={{ fontSize: 13, whiteSpace: 'nowrap', color: to > from ? token.colorSuccessText : token.colorErrorText }}>
      → {money(to)}
    </span>
  );
}
