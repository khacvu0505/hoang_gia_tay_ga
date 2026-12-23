// One target in millions (tr) for the Chỉ tiêu KPI table.
import { useState } from 'react';
import { InputNumber } from 'antd';

const TR = 1_000_000;

/** Saves on Enter or when leaving the box, only when the value changed and is above 0. */
export function TargetInput({ value, label, onSave }: { value: number; label: string; onSave: (vnd: number) => void }) {
  const [draft, setDraft] = useState<number | null>(value / TR);
  const save = () => {
    if (draft !== null && draft > 0 && Math.round(draft * TR) !== value) onSave(Math.round(draft * TR));
    else setDraft(value / TR); // empty, ≤ 0 or unchanged: put the old value back
  };
  return (
    <InputNumber<number>
      size="small"
      step={10}
      value={draft}
      onChange={setDraft}
      onBlur={save}
      onPressEnter={save}
      decimalSeparator=","
      aria-label={label}
      style={{ width: 110 }}
    />
  );
}
