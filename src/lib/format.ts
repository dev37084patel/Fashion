export interface CountryCurrency {
  code: string;
  name: string;
  currency: string;
  symbol: string;
  locale: string;
  rateFromInr: number;
  shippingNote: string;
}

export const SUPPORTED_COUNTRIES: CountryCurrency[] = [
  { code: 'IN', name: 'India', currency: 'INR', symbol: '₹', locale: 'en-IN', rateFromInr: 1, shippingNote: 'Free express shipping above ₹4,999' },
  { code: 'US', name: 'United States', currency: 'USD', symbol: '$', locale: 'en-US', rateFromInr: 0.012, shippingNote: 'International courier 5–8 business days' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP', symbol: '£', locale: 'en-GB', rateFromInr: 0.0094, shippingNote: 'Duties-paid courier 5–7 business days' },
  { code: 'EU', name: 'Europe', currency: 'EUR', symbol: '€', locale: 'en-IE', rateFromInr: 0.011, shippingNote: 'Express EU delivery 5–8 business days' },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED', symbol: 'AED ', locale: 'en-AE', rateFromInr: 0.044, shippingNote: 'Express Gulf delivery 3–5 business days' },
  { code: 'SG', name: 'Singapore', currency: 'SGD', symbol: 'S$', locale: 'en-SG', rateFromInr: 0.016, shippingNote: 'Asia express delivery 4–6 business days' },
  { code: 'AU', name: 'Australia', currency: 'AUD', symbol: 'A$', locale: 'en-AU', rateFromInr: 0.018, shippingNote: 'DHL Express 6–9 business days' },
  { code: 'CA', name: 'Canada', currency: 'CAD', symbol: 'C$', locale: 'en-CA', rateFromInr: 0.017, shippingNote: 'Tracked air courier 6–9 business days' },
];

export function getCountryByCode(code: string): CountryCurrency {
  return SUPPORTED_COUNTRIES.find((c) => c.code === code) ?? SUPPORTED_COUNTRIES[0];
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPriceForCountry(amountInr: number, countryCode = 'IN'): string {
  const country = getCountryByCode(countryCode);
  if (country.code === 'IN') {
    return formatInr(amountInr);
  }
  const converted = Math.round(amountInr * country.rateFromInr);
  try {
    return new Intl.NumberFormat(country.locale, {
      style: 'currency',
      currency: country.currency,
      maximumFractionDigits: 0,
    }).format(converted);
  } catch {
    return `${country.symbol}${converted.toLocaleString('en-US')}`;
  }
}

export function discountPercent(price: number, discountPrice: number | null): number {
  if (!discountPrice || discountPrice >= price) return 0;
  return Math.round(((price - discountPrice) / price) * 100);
}

export function recommendSizeFromMeasurements(input: {
  heightCm: number;
  weightKg: number;
  chestCm?: number;
  fitPreference?: 'slim' | 'regular' | 'relaxed';
  availableSizes: string[];
}): { size: string; rationale: string } {
  const { heightCm, weightKg, chestCm, fitPreference = 'regular', availableSizes } = input;
  const standardOrder = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  let idx = 2; // default M

  if (chestCm && chestCm > 0) {
    if (chestCm < 88) idx = 0;
    else if (chestCm < 94) idx = 1;
    else if (chestCm < 100) idx = 2;
    else if (chestCm < 107) idx = 3;
    else if (chestCm < 114) idx = 4;
    else idx = 5;
  } else {
    const bmiScore = weightKg / Math.pow(heightCm / 100, 2);
    if (bmiScore < 18.8) idx = 0;
    else if (bmiScore < 21.2) idx = 1;
    else if (bmiScore < 23.8) idx = 2;
    else if (bmiScore < 26.8) idx = 3;
    else if (bmiScore < 29.8) idx = 4;
    else idx = 5;
  }

  if (fitPreference === 'slim') idx = Math.max(0, idx - 1);
  if (fitPreference === 'relaxed') idx = Math.min(standardOrder.length - 1, idx + 1);

  const ideal = standardOrder[idx];
  const matched =
    availableSizes.find((s) => s.toUpperCase() === ideal) ??
    availableSizes.find((s) => s.toUpperCase().includes(ideal)) ??
    availableSizes[Math.min(Math.floor(availableSizes.length / 2), availableSizes.length - 1)] ??
    'M';

  return {
    size: matched,
    rationale: `Based on ${heightCm} cm height, ${weightKg} kg weight${chestCm ? `, ${chestCm} cm chest` : ''}, and a ${fitPreference} fit preference.`,
  };
}
