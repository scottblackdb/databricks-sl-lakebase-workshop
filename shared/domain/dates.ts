/** Minimal UTC date helpers on ISO 'YYYY-MM-DD' strings (no timezone surprises). */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIso(s: unknown): Date | null {
  if (typeof s !== 'string') return null;
  const m = ISO.exec(s.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCMonth() === Number(m[2]) - 1 ? d : null;
}

export function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 'YYYY-MM' -> first day of that month. */
export function monthStart(month: string): Date {
  const [y = NaN, m = NaN] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1));
}

export function addMonths(d: Date, n: number): Date {
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate()));
  // clamp overflow (e.g. Jan 31 + 1 month -> Feb 28/29)
  if (r.getUTCDate() !== d.getUTCDate()) r.setUTCDate(0);
  return r;
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86_400_000);
}

export function endOfMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** Whole years of age on date `on`. */
export function ageOn(dob: Date, on: Date): number {
  let age = on.getUTCFullYear() - dob.getUTCFullYear();
  const m = on.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

export function minDate(a: Date, b: Date): Date {
  return a.getTime() <= b.getTime() ? a : b;
}
