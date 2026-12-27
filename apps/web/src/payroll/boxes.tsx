// Boxes for amounts and days. Thousands show while typing: 5.310.000.
import type { ReactNode } from 'react';
import { InputNumber, type InputNumberProps } from 'antd';
import { plainNumber } from '../text';
import { amountText } from './pay';

type Props<T> = { label: ReactNode; value: T; onChange: (v: T) => void; disabled?: boolean; hint?: string; placeholder?: string };

function Field({ label, hint, children }: { label: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <label style={{ display: 'block', minWidth: 0 }}>
      <span style={{ display: 'block', marginBottom: 4 }}>{label}</span>
      {children}
      {hint && <span className="hg-lb" style={{ display: 'block', marginTop: 2 }}>{hint}</span>}
    </label>
  );
}

/** Whole đồng, without a label. `minus`: may be below 0. */
export function MoneyInput({ minus, ...props }: Pick<InputNumberProps<number>, 'value' | 'onChange' | 'disabled' | 'placeholder' | 'onKeyDown' | 'aria-label' | 'id'> & { minus?: boolean }) {
  return (
    <InputNumber<number>
      size="large" controls={false} keyboard={false} inputMode={minus ? 'text' : 'numeric'} style={{ width: '100%' }} suffix="đ"
      min={minus ? -1_000_000_000 : 0} max={1_000_000_000} precision={0}
      formatter={(v) => (v === undefined || (v as unknown) === '' ? '' : String(v).replace(/\B(?=(\d{3})+$)/g, '.'))}
      parser={(t) => amountText(t ?? '') as unknown as number}
      {...props}
    />
  );
}
export function MoneyBox({ label, hint, ...box }: Props<number | null> & { minus?: boolean }) {
  return <Field label={label} hint={hint}><MoneyInput {...box} /></Field>;
}

/** Days (halves too) or times. */
export function CountBox({ label, value, onChange, disabled, hint, placeholder, unit, whole, min = 0, max = 31 }: Props<number | null> & { unit?: string; whole?: boolean; min?: number; max?: number }) {
  return (
    <Field label={label} hint={hint}>
      <InputNumber<number>
        size="large" controls={false} inputMode={whole ? 'numeric' : 'decimal'} style={{ width: '100%' }} disabled={disabled} placeholder={placeholder} suffix={unit}
        min={min} max={max} precision={whole ? 0 : undefined} value={value} onChange={(v) => onChange(v === null ? null : Math.round(v * 100) / 100)}
        decimalSeparator="," parser={(t) => plainNumber(t ?? '') as unknown as number}
      />
    </Field>
  );
}

/** 0 is an empty box with a grey 0. With a real 0 in it, digits typed after clearing the box land before that 0: 1.500.000 becomes 15.000.000. */
export const orZero = (n: number) => ({ value: n || null, placeholder: '0' });

export const Fields = ({ children }: { children: ReactNode }) => <div className="hg-fields">{children}</div>;
