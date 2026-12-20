// Colors for attendance states. Each state keeps the same color on every chart.
// Đúng giờ = blue, Trễ = yellow, Vắng = red (absence used to be aqua-green, which reads as "good").
// Validated with the dataviz validate_palette.js on 20/12 (plans/2026-12-20-colors-and-fonts.md):
// light on #ffffff → no FAIL; contrast WARN on yellow (2.05:1) → numbers are printed + a table view exists;
// dark on #141414 → all checks pass (worst adjacent CVD ΔE 10.7, normal-vision ΔE 18.2).
// Rejected: green/amber/red (green↔amber CVD ΔE 5.1), blue/orange/red (orange↔red normal-vision ΔE 9.4).
export type StatusKey = 'on_time' | 'late' | 'absent';

const LIGHT: Record<StatusKey, string> = { on_time: '#257de0', late: '#f2a600', absent: '#ec4647' };
const DARK: Record<StatusKey, string> = { on_time: '#338ced', late: '#d28e05', absent: '#dc3c3d' };

export const statusColors = (dark: boolean) => (dark ? DARK : LIGHT);

export const STATUS_LABEL: Record<StatusKey, string> = { on_time: 'Đúng giờ', late: 'Trễ', absent: 'Vắng' };

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Text color for a label printed on a colored fill: white, unless white is under 3:1 there (yellow) → near-black. */
export function labelInk(fill: string): string {
  return 1.05 / (luminance(fill) + 0.05) >= 3 ? '#ffffff' : '#0b0b0b';
}
