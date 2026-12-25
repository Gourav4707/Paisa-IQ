/**
 * Exact INR / paise monetary helpers.
 * All database monetary columns use PostgreSQL NUMERIC(14, 2) or integer paise.
 * These helpers eliminate floating-point drift in arithmetic and DB serialization.
 */

export function toPaise(amount: number | string | null | undefined): number {
  const parsed = typeof amount === 'string' ? parseFloat(amount) : Number(amount ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round((parsed + Number.EPSILON) * 100);
}

export function fromPaise(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

export function roundMoney(amount: number | string | null | undefined): number {
  return fromPaise(toPaise(amount));
}

export function toDbNumeric(amount: number | string | null | undefined): string {
  return (toPaise(amount) / 100).toFixed(2);
}

export function fromDbNumeric(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(parsed)) return 0;
  return roundMoney(parsed);
}

export function addMoney(a: number, b: number): number {
  return fromPaise(toPaise(a) + toPaise(b));
}

export function subtractMoney(a: number, b: number): number {
  return fromPaise(toPaise(a) - toPaise(b));
}

export function percentOf(part: number, whole: number): number {
  if (!Number.isFinite(whole) || whole <= 0) return 0;
  return Math.round((toPaise(part) / toPaise(whole)) * 1000) / 10;
}
