// The small parts every page is made of: page, header, buttons in a row, loading, stripes, up and down.
import { useEffect, useState, type ReactNode } from 'react';
import { pct1 } from '../sales/sales';
import { useWaited } from './clock';

/**
 * One page. Its blocks rise one after the other the first time it is shown, then never again. `ready`: wait for the numbers.
 * `waiting`: the numbers belong to another day or month than the one chosen. They fade; a text says what is coming, `true` only fades (the new ones could not be loaded).
 */
export function Page({ children, ready = true, narrow, waiting = false }: { children: ReactNode; ready?: boolean; narrow?: boolean; waiting?: string | boolean }) {
  const [enter, setEnter] = useState(true);
  const clock = useWaited();
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setEnter(false), 1700);
    return () => clearTimeout(t);
  }, [ready]);
  return (
    <div className={`hg-page${enter ? ' hg-enter' : ''}${waiting ? ' old' : ''}`} aria-busy={typeof waiting === 'string' || undefined} style={{ ...(enter && clock), ...(narrow && { maxWidth: 640 }) }}>
      {typeof waiting === 'string' && (
        <div className="hg-fetch" role="status">
          <span><Loading small /> {waiting}</span>
        </div>
      )}
      {children}
    </div>
  );
}

export function PageHead({ title, children, actions, above, beside }: { title: ReactNode; children?: ReactNode; actions?: ReactNode; above?: ReactNode; /** a link to the sister page, on the line of the title */ beside?: ReactNode }) {
  return (
    <header className="hg-head">
      <div>
        {above}
        {beside ? <div className="hg-h1l"><h1>{title}</h1>{beside}</div> : <h1>{title}</h1>}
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

/** Progress as a solid bar, 0..1. The number is always written next to it. `need`: a mark where it should be by now; what is past the mark is green. */
export function TickBar({ share, need }: { share: number; need?: number }) {
  const at = (v: number) => `${Math.min(100, Math.max(0, v * 100))}%`;
  const [end, mark] = [at(share), at(Math.min(share, need ?? share))];
  return (
    <span aria-hidden className="hg-bar" style={{ background: `linear-gradient(90deg, var(--col) ${mark}, var(--up) ${mark} ${end}, var(--dim) ${end})` }}>
      {need !== undefined && <i style={{ left: at(need) }} />}
    </span>
  );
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
