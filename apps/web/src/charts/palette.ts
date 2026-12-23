// How a person's day is shown, everywhere the same: late stands out in orange, absent in the ink of the text, on time stays quiet.
// The word is always beside it. Colours: look/look.css (checked with the dataviz validator, plans/2026-12-23-compare-chart.md).
export type StatusKey = 'on_time' | 'late' | 'absent';
export const STATUS_COLOR: Record<StatusKey, string> = { on_time: 'var(--old)', late: 'var(--col)', absent: 'var(--ink)' };
export const STATUS_LABEL: Record<StatusKey, string> = { on_time: 'Đúng giờ', late: 'Trễ', absent: 'Vắng' };
