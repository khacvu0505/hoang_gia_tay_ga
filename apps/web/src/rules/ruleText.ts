// One plain sentence that shows how a rule counts late minutes (the same way the summary SQL does):
// late if the first "in" is after lateAfter + grace; minutes count from lateAfter, rounded up.
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const toHHMM = (min: number) => {
  const t = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

export function ruleExample(lateAfter: string, graceMin: number, earlyBefore: string): string {
  const line = toMin(lateAfter) + graceMin;
  const sample = line + 6;
  const lateBy = sample - toMin(lateAfter);
  return (
    `Vào lúc ${toHHMM(line)} vẫn đúng giờ; vào ${toHHMM(sample)} là trễ ${lateBy} phút (tính từ ${lateAfter}` +
    `${graceMin ? `; cho phép trễ thêm ${graceMin} phút, quá số đó thì tính trễ từ đầu` : ''}). Ra trước ${earlyBefore} là về sớm.`
  );
}
