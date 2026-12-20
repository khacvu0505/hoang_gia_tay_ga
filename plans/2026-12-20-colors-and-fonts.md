# Colors & fonts — review and proposal

Status: **implemented 20/12** (black main color, Be Vietnam Pro, blue/yellow/red attendance). Section 3.1 was replaced by "black + red logo only" after reading the website (1b).

## 1. What the app uses today (audit, 20/12)

Evidence: `apps/web/src/theme.tsx`, `apps/web/src/charts/palette.ts`, `apps/web/src/charts/SalesChart.tsx`, grep over `apps/web/src`.

- **Theme**: antd defaults. Only `borderRadius: 8` is set (`theme.tsx`). Main color = antd blue `#1677ff`
  (also hard-coded in the favicon, `index.html`). Light and dark mode both follow antd's algorithms.
- **Most UI color comes from tokens**: `token.colorText` ×18, `colorBorderSecondary` ×14, `colorTextSecondary` ×12,
  `colorSuccess` ×10, `colorError` ×8, `colorWarning` ×7, `colorPrimary` ×7. Good: one theme change reaches them all.
- **Hard-coded colors**: `#888` in `pages/UploadPage.tsx:152` (ignores dark mode). `#fff` on the logo and segmented bar (fine).
- **Charts**: `palette.ts` uses validated slots 1–3: blue `#257de0` = Đúng giờ, orange `#f47230` = Trễ,
  **aqua-green `#00b894` = Vắng**. `SalesChart.tsx` uses the same three colors for the 3 brands.
- **Tags**: `color="red"` for error reasons (ok), `color: 'purple'` for "Mặc định" (`KpiTargetsPage.tsx:23`). That's a
  one-off color with no clear meaning.
- **Font**: no font is set. Antd's system font stack is used (SF on Mac, Segoe UI on Windows). Vietnamese renders ok.
- **Font sizes**: 12 px ×34, 13 ×9, **11 ×7**. Big numbers: **22 / 28 / 30** (`OverviewPage:219`, `parts.tsx:44`,
  `SalesPage:213,356`, `KpiTargetsPage:284`). Same kind of number, three sizes. No `tabular-nums` in tables.
- **Logo** (sampled from `taygahoanggia.com/logo.webp`): brand red **`#e20600`**.

### 1b. The company website (taygahoanggia.com, read 20/12)

CSS variables on the homepage: `--bg #fff`, `--ink #14161b`, `--mut #5f6672`, `--soft #f4f5f7`, `--line #e7e9ed`,
`--red #e3060f`, `--pink #fff1f1`. Font: **Be Vietnam Pro** (Google Fonts, 400–900). Light mode only (the site forces
`color-scheme: light`). Look = white + near-black + one red.

## 2. Problems worth fixing

1. **"Vắng" is green.** Green reads as "good", but absence is bad. This is the biggest color problem.
2. **Generic antd look.** The blue `#1677ff` + grey is the antd default, and nothing ties it to Hoàng Gia except the logo.
3. **Big numbers use 3 sizes** and 11 px text is too small for managers reading on a laptop.
4. Small leftovers: `#888`, the purple tag, the blue favicon.

## 3. Proposal

### 3.1 Direction: "deep blue + brand red accent" (recommended)

- **Main color (buttons, links, selected menu)**: `#2563eb`. Deeper than antd's blue, white text on it = 5.17:1
  (antd's `#1677ff` = 4.10:1, below the 4.5 rule for normal text). Dark mode: antd's dark algorithm steps it from the same seed.
- **Brand red `#e20600`**: logo + favicon only. Not used as the main color, because red already means
  "error / alert" across the app (Lỗi dữ liệu, ▼, error tags).
- **Error / warning / success**: keep antd's semantic colors (they already pass in both modes).
- **Page background (light)**: `#f5f6f8`, a slightly cool grey (antd: `#f5f5f5`). Cards stay white. Dark mode unchanged.

Rejected: **red as the main color**. It matches the logo, but then "primary button" and "error" look the same.

### 3.2 Attendance colors (charts)

Validated with the dataviz `validate_palette.js` (light on `#ffffff`, dark on `#141414`):

| State | Light | Dark |
|---|---|---|
| Đúng giờ | `#257de0` blue (same) | `#338ced` (same) |
| Trễ | `#f2a600` yellow | `#d28e05` |
| Vắng | `#ec4647` red | `#dc3c3d` |

- Light: no FAIL. One WARN: yellow is 2.05:1 on white, which is covered because numbers are printed and a table view exists.
- Dark: all checks pass (worst colorblind ΔE 10.7, normal 18.2).
- Tried and **rejected**: green / amber / red "traffic light". It fails the colorblind check (green vs amber ΔE 5.1, the target is 8).
  Blue / orange / red was also rejected: orange vs red only reaches ΔE 9.4 for normal eyes.
- Sales brands keep slots 1–3 (blue / orange / aqua): brands are names, not good/bad.

### 3.3 Font

- **Inter** (self-hosted via `@fontsource-variable/inter`, Vietnamese + Latin subsets only). It is built for UI and
  has tabular numbers, and table digits will line up. Fallback: the current system stack.
  *Not verified yet:* the exact download size. I'll check it after install, and if it adds too much I'll stay with the system font.
- Alternative: **Be Vietnam Pro** (made for Vietnamese). Nicer for headings, wider and looser in dense tables.
- Keep the system font = zero risk, zero download. Only the numbers fix (below) applies.

### 3.4 Sizes

- Big numbers: **28 px** for the main KPI cards, **22 px** for small cards (one rule, not 22/28/30).
- Smallest text: **12 px** (the 7 places at 11 px move up).
- `font-variant-numeric: tabular-nums` on tables and chart axes.

## 4. Steps (after approval, one at a time)

1. `theme.tsx`: `colorPrimary`, `colorBgLayout`, `fontFamily` (+ font install if chosen).
2. `charts/palette.ts`: new attendance colors + update the comment with the validator results.
3. Number sizes / 11 px → 12 px / tabular numbers (Overview, Sales, KPI targets, `dashboard/parts.tsx`).
4. Leftovers: `#888` → `token.colorTextTertiary`, purple tag → default tag, favicon → red HG `#e20600`.
5. `npm run lint && npm test`, then look at every page in light + dark mode.

## 5. Open questions

1. Main color: deep blue `#2563eb` (recommended), or keep antd blue?
2. Font: Inter (recommended), Be Vietnam Pro, or keep the system font?
3. OK to make "Vắng" red and "Trễ" yellow? Users who already saw the demo will notice the change.

## 6. Follow-up (20/12)

- Dark mode first kept antd's neutral darks, and the user saw no change. It now uses the website's dark ink:
  page `#0e0f12`, cards `#16181d`, popups `#1b1d22`, borders `#33363d` / `#24272d`, text `#f4f5f7`.
  Both chart palettes re-validated on `#16181d`: all checks pass.
