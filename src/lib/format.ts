export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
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
