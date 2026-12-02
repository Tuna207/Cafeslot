import type { Cafe, CafeFilters, CheckIn } from './types.ts';

export function parseLatLng(latLng: string): [number, number] | null {
  const parts = latLng.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return null;
  }
  return [parts[0], parts[1]];
}

export function filterCafes(cafes: Cafe[], filters: CafeFilters): Cafe[] {
  const q = filters.query.trim().toLowerCase();
  return cafes.filter((cafe) => {
    if (q && !`${cafe.name} ${cafe.address}`.toLowerCase().includes(q)) return false;
    if (filters.onlyGreen && cafe.status !== 'Xanh') return false;
    if (filters.quiet && !cafe.noise_level.toLowerCase().includes('yên tĩnh')) return false;
    if (filters.groupTable && !cafe.group_table) return false;
    if (filters.manyOutlets && !cafe.power_outlets.toLowerCase().includes('nhiều')) return false;
    if (filters.open247 && !cafe.open_247) return false;
    return true;
  });
}

export function computeUserPoints(checkIns: CheckIn[], userEmail: string): number {
  const target = userEmail.trim().toLowerCase();
  return checkIns
    .filter((c) => c.user_email.trim().toLowerCase() === target)
    .reduce((sum, c) => sum + (Number(c.points_earned) || 0), 0);
}

export function nextSequentialId(prefix: string, existingIds: string[]): string {
  const maxNum = existingIds.reduce((max, id) => {
    const match = id.match(/(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

export const CHECKIN_COOLDOWN_MS = 2 * 60 * 60 * 1000;

export function isWithinCheckInCooldown(
  checkIns: CheckIn[],
  userEmail: string,
  cafeId: string,
  nowMs = Date.now(),
  cooldownMs = CHECKIN_COOLDOWN_MS,
): boolean {
  const email = userEmail.trim().toLowerCase();
  if (!email) return false;
  return checkIns.some((c) => {
    if (c.cafe_id !== cafeId || c.user_email.trim().toLowerCase() !== email) return false;
    const ts = new Date(c.timestamp.replace(' ', 'T')).getTime();
    return !Number.isNaN(ts) && nowMs - ts < cooldownMs;
  });
}

export function maskPhone(phone: string): string {
  const s = phone.trim();
  if (s.length < 6) return '***';
  return `${s.slice(0, 3)}****${s.slice(-3)}`;
}

export function formatNowTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}
