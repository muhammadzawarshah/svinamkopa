/**
 * Currencies the couple can offer for gifts. Used by the admin picker and to
 * show a friendly name/symbol to guests in the Send-gift popup.
 */
export type Currency = { code: string; name: string; symbol: string };

export const CURRENCIES: Currency[] = [
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳' },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'Fr' },
];

const BY_CODE = new Map(CURRENCIES.map((c) => [c.code, c]));

/** Looks up a currency; falls back to the raw code if it isn't in the list. */
export function currencyOf(code: string): Currency {
  return BY_CODE.get(code) ?? { code, name: code, symbol: '' };
}

/** e.g. "GBP · British Pound (£)" — for dropdown labels. */
export function currencyLabel(code: string): string {
  const c = currencyOf(code);
  return c.symbol ? `${c.code} · ${c.name} (${c.symbol})` : `${c.code} · ${c.name}`;
}
