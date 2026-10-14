/**
 * Prices travel as integer minor units (cents) everywhere — API, database and
 * both payment providers. Formatting is the only place they become decimal.
 */
export function formatMoney(minorUnits: number, currency = 'EUR'): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: minorUnits % 100 === 0 ? 0 : 2,
  }).format(minorUnits / 100);
}

/** Parses a price typed as "19" or "19.50" back into minor units. */
export function parseMoney(input: string): number {
  const value = Number(String(input).replace(',', '.').trim());
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : 0;
}
