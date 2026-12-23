// The small parts every page is made of: page, header, buttons in a row, loading, stripes, up and down.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { pct1 } from '../sales/sales';

/** One page. Its blocks rise one after the other the first time it is shown, then never again. `ready`: wait for the numbers. */
export function Page({ children, ready = true, narrow }: { children: ReactNode; ready?: boolean; narrow?: boolean }) {
  const [enter, setEnter] = useState(true);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setEnter(false), 1700);
    return () => clearTimeout(t);
  }, [ready]);
  return (
    <div className={enter ? 'hg-page hg-enter' : 'hg-page'} style={narrow ? { maxWidth: 640 } : undefined}>
      {children}
    </div>
  );
}

export function PageHead({ title, children, actions, above }: { title: ReactNode; children?: ReactNode; actions?: ReactNode; above?: ReactNode }) {
  return (
    <header className="hg-head">
      <div>
        {above}
        <h1>{title}</h1>
        {children && <div className="hg-lb">{children}</div>}
      </div>
      {actions && <div className="hg-acts">{actions}</div>}
    </header>
  );
}

export function Loading({ small }: { small?: boolean }) {
  return (
    <div className={small ? 'hg-load small' : 'hg-load'} role="status">
      <i aria-hidden />
      {small ? <span className="hg-sr">Đang tải</span> : 'Đang tải…'}
    </div>
  );
}

export type SegOption<T extends string> = { value: T; label: ReactNode; disabled?: boolean; title?: string };
/** Buttons in one frame, one of them chosen. On a phone the brand filter swipes sideways (`swipe`). */
export function Seg<T extends string>({ value, onChange, options, label, swipe }: { value: T; onChange: (v: T) => void; options: SegOption<T>[]; label: string; swipe?: boolean }) {
  return (
    <div className={swipe ? 'hg-swipe' : undefined}>
      <div className="hg-seg" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            disabled={o.disabled}
            title={o.title}
            onClick={(e) => {
              onChange(o.value);
              if (swipe) e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' });
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Progress as the stripes of a dial, 0..1. The number is always written next to it. */
export function TickBar({ share, grow }: { share: number; grow?: boolean }) {
  const p = `${Math.min(100, Math.max(0, share * 100))}%`;
  const style: CSSProperties = { background: `linear-gradient(90deg, var(--col2) ${p}, var(--dim) ${p})`, ...(grow ? { flex: 1 } : {}) };
  return <span aria-hidden className="hg-bar hg-stripes" style={style} />;
}

/** ▲ 5,0% / ▼ 3,2% / bằng nhau. As shown, with one decimal: 0,04% is "bằng nhau". null = nothing to compare with. */
export function Change({ share }: { share: number | null }) {
  if (share === null) return <span className="hg-same">–</span>;
  const p = Math.round(share * 1000);
  if (p === 0) return <span className="hg-same">bằng nhau</span>;
  return (
    <span className={p > 0 ? 'hg-up' : 'hg-down'}>
      {p > 0 ? '▲' : '▼'} {pct1(Math.abs(share))}
    </span>
  );
}

const BRAND_COLORS = 3;
/** The colour of a brand never depends on the filter: always its place in the full list. The name is always beside it. */
export function BrandDot({ brand, brands }: { brand: string; brands: string[] }) {
  const i = brands.indexOf(brand);
  return <i aria-hidden className="hg-dot" style={{ background: i >= 0 && i < BRAND_COLORS ? `var(--b${i})` : 'var(--ink3)' }} />;
}

export function BrandFilter({ value, onChange, brands }: { value: string | null; onChange: (v: string | null) => void; brands: string[] }) {
  return (
    <Seg
      swipe
      label="Lọc thương hiệu"
      value={value ?? ''}
      onChange={(v) => onChange(v || null)}
      options={[
        { value: '', label: 'Tất cả' },
        ...brands.map((b) => ({
          value: b,
          label: (
            <>
              <BrandDot brand={b} brands={brands} />
              {b}
            </>
          ),
        })),
      ]}
    />
  );
}
