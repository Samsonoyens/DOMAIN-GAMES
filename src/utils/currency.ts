import type { CurrencyCode } from '../types/store';

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; label: string; rateFromNgn: number }
> = {
  NGN: { symbol: '₦', label: 'NGN (₦)', rateFromNgn: 1 },
  USD: { symbol: '$', label: 'USD ($)', rateFromNgn: 1 / 1600 },
  GBP: { symbol: '£', label: 'GBP (£)', rateFromNgn: 1 / 2020 },
  EUR: { symbol: '€', label: 'EUR (€)', rateFromNgn: 1 / 1720 },
};

export function getDiscountedNgn(priceNgn: number, discountPercent: number): number {
  const pct = Math.max(0, Math.min(95, discountPercent || 0));
  return Math.max(0, Math.round(priceNgn * (1 - pct / 100)));
}

export function formatCurrency(amountNgn: number, currency: CurrencyCode): string {
  if (amountNgn === 0) {
    return 'Free';
  }
  const meta = CURRENCY_META[currency] || CURRENCY_META.NGN;
  const converted = amountNgn * meta.rateFromNgn;
  if (currency === 'NGN') {
    return `₦${Math.round(converted).toLocaleString('en-NG')}`;
  }
  return `${meta.symbol}${converted.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
