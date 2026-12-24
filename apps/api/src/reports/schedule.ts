// When is a message due? Vietnam has no summer time, so the offset is fixed.
import { BadRequestException } from '@nestjs/common';

const VN = 7 * 3_600_000;
const MINUTE = 60_000;
/** The server was off at the planned time: still send when it is back within this long. */
export const LATE_OK_MIN = 60;
export const MAX_TIMES = 3;

export type Settings = { enabled: boolean; times: string[] };
/** Start and end of the day; only what the page shows before the owner chooses. */
export const DEFAULTS: Settings = { enabled: false, times: ['09:00', '18:00'] };

export const vnDay = (now: number) => new Date(now + VN).toISOString().slice(0, 10);

/** Planned times of today that have come, not longer than LATE_OK_MIN ago, and not from before the last change of the settings. */
export function dueTimes(times: string[], now: number, changedAt: number): string[] {
  const day = vnDay(now);
  return times.filter((t) => {
    const at = Date.parse(`${day}T${t}:00+07:00`);
    return at <= now && now - at < LATE_OK_MIN * MINUTE && at > changedAt;
  });
}

export function parseSettings(body: unknown): Settings {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.enabled !== 'boolean') throw new BadRequestException('enabled must be true or false.');
  if (!Array.isArray(b.times) || !b.times.every((t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) throw new BadRequestException('Giờ gửi chưa đúng.');
  const times = [...new Set(b.times as string[])].sort();
  if (times.length < 1 || times.length > MAX_TIMES) throw new BadRequestException(`Chọn từ 1 đến ${MAX_TIMES} giờ khác nhau.`);
  return { enabled: b.enabled, times };
}
