const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrNumberFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Format an amount in Indian Rupees with standard Indian digit grouping (₹12,45,000).
 */
export function formatINR(amount: number, showSign = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safe);
  const absFormatted = inrFormatter.format(Math.abs(rounded));
  if (rounded < 0) return `-${absFormatted}`;
  if (showSign && rounded > 0) return `+${absFormatted}`;
  return absFormatted;
}

/**
 * Compact INR formatting using Indian scale: K (thousands), L (lakhs), Cr (crores).
 */
export function formatINRCompact(amount: number, showSign = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const prefix = safe < 0 ? '-₹' : showSign && safe > 0 ? '+₹' : '₹';

  if (abs >= 1e7) {
    return `${prefix}${(abs / 1e7).toFixed(2)} Cr`;
  }
  if (abs >= 1e5) {
    return `${prefix}${(abs / 1e5).toFixed(2)} L`;
  }
  if (abs >= 1e3) {
    return `${prefix}${(abs / 1e3).toFixed(1)}k`;
  }
  return `${prefix}${Math.round(abs)}`;
}

/**
 * PDF-safe INR string (jsPDF standard fonts lack the Unicode ₹ glyph).
 */
export function formatINRPdf(amount: number, showSign = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const absFormatted = inrNumberFormatter.format(Math.abs(Math.round(safe)));
  if (safe < 0) return `-INR ${absFormatted}`;
  if (showSign && safe > 0) return `+INR ${absFormatted}`;
  return `INR ${absFormatted}`;
}

export function formatNumberIN(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return inrNumberFormatter.format(Math.round(value));
}

export function formatDecimalIN(value: number): string {
  if (!Number.isFinite(value)) return '0.00';
  return inrDecimalFormatter.format(value);
}

export function formatPercent(ratioOrPercent: number, decimals = 1, isRatio = true): string {
  const val = isRatio ? ratioOrPercent * 100 : ratioOrPercent;
  if (!Number.isFinite(val)) return '0.0%';
  return `${val.toFixed(decimals)}%`;
}

export const BUDGET_MIN_INR = 10_000;
export const BUDGET_MAX_INR = 2_000_000;

/**
 * Parse a user-entered INR budget string into a clamped integer rupee amount.
 * Accepts plain digits, commas, ₹/INR prefixes, and k / L / lakh / Cr suffixes.
 * Returns null if the input cannot be parsed as a positive finite number.
 */
export function parseBudgetINR(
  raw: string,
  min = BUDGET_MIN_INR,
  max = BUDGET_MAX_INR,
): number | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/₹|inr/g, '')
    .replace(/[,\s_]/g, '');

  if (!cleaned) return null;

  const match = cleaned.match(/^(\d+(?:\.\d+)?)(k|l|lac|lacs|lakh|lakhs|cr|crore|crores)?$/);
  if (!match) return null;

  const numeric = Number(match[1]);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;

  const suffix = match[2];
  let multiplier = 1;
  if (suffix === 'k') multiplier = 1_000;
  else if (suffix && suffix.startsWith('l')) multiplier = 100_000;
  else if (suffix && suffix.startsWith('c')) multiplier = 10_000_000;

  const amount = Math.round(numeric * multiplier);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  return Math.max(min, Math.min(max, amount));
}

