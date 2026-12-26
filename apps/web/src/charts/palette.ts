// How a person's day is shown, everywhere the same: late stands out in orange, absent in the ink of the text, on time and a day off stay quiet.
// The word is always beside it. Colours: look/look.css (checked with the dataviz validator, plans/2026-12-23-compare-chart.md).
export type StatusKey = 'on_time' | 'late' | 'absent' | 'off';
export const STATUS_COLOR: Record<StatusKey, string> = { on_time: 'var(--old)', late: 'var(--col)', absent: 'var(--ink)', off: 'var(--line2)' };
export const STATUS_LABEL: Record<StatusKey, string> = { on_time: 'Đúng giờ', late: 'Trễ', absent: 'Vắng', off: 'Nghỉ' };
