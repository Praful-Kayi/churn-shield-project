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
