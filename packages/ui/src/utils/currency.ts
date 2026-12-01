/**
 * Multi-Currency Lossless BigInt Formatter
 * Zero floating-point math: all grouping, decimal extraction, and compact labels
 * operate strictly on BigInt arithmetic and integer strings.
 */

export type NumberFormatLocale = 'en-IN' | 'en-US' | 'en-GB' | 'de-DE';

export interface CurrencyMetadata {
  code: string;
  symbol: string;
  name: string;
  decimals: number;
  defaultNumberFormat: NumberFormatLocale;
}

export const SUPPORTED_CURRENCIES: readonly CurrencyMetadata[] = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2, defaultNumberFormat: 'en-IN' },
  { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2, defaultNumberFormat: 'en-US' },
  { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2, defaultNumberFormat: 'de-DE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2, defaultNumberFormat: 'en-GB' },
  { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', decimals: 2, defaultNumberFormat: 'en-US' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2, defaultNumberFormat: 'en-US' },
] as const;

const CURRENCY_MAP = new Map<string, CurrencyMetadata>(
  SUPPORTED_CURRENCIES.map((c) => [c.code.toUpperCase(), c])
);

export interface FormatCurrencyMinorOptions {
  currencyCode?: string;
  numberFormat?: NumberFormatLocale;
  showSign?: boolean;
  compact?: boolean;
  privacyMasked?: boolean;
  omitZeroDecimals?: boolean;
}

function parseLosslessBigInt(input: bigint | string): bigint {
  if (typeof input === 'bigint') return input;
  const trimmed = input.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Invalid BigInt minor unit string: "${input}"`);
  }
  return BigInt(trimmed);
}

function groupDigitsIndian(intDigits: string, separator: string): string {
  if (intDigits.length <= 3) return intDigits;
  const tail = intDigits.slice(-3);
  const head = intDigits.slice(0, -3);
  const pairs: string[] = [];
  for (let i = head.length; i > 0; i -= 2) {
    const start = i - 2 >= 0 ? i - 2 : 0;
    pairs.unshift(head.slice(start, i));
  }
  return `${pairs.join(separator)}${separator}${tail}`;
}

function groupDigitsStandard(intDigits: string, separator: string): string {
  if (intDigits.length <= 3) return intDigits;
  const groups: string[] = [];
  for (let i = intDigits.length; i > 0; i -= 3) {
    const start = i - 3 >= 0 ? i - 3 : 0;
    groups.unshift(intDigits.slice(start, i));
  }
  return groups.join(separator);
}

function formatCompactMajor(
  absMajor: bigint,
  numberFormat: NumberFormatLocale,
  decimalSep: string
): string | null {
  const formatUnit = (divisor: bigint, suffix: string): string => {
    const whole = absMajor / divisor;
    const tenths = ((absMajor % divisor) * 10n) / divisor;
    if (tenths === 0n) {
      return `${whole}${suffix}`;
    }
    return `${whole}${decimalSep}${tenths}${suffix}`;
  };

  if (numberFormat === 'en-IN') {
    if (absMajor >= 10_000_000n) return formatUnit(10_000_000n, 'Cr');
    if (absMajor >= 100_000n) return formatUnit(100_000n, 'L');
    if (absMajor >= 1_000n) return formatUnit(1_000n, 'k');
    return null;
  }

  if (absMajor >= 1_000_000_000n) return formatUnit(1_000_000_000n, 'B');
  if (absMajor >= 1_000_000n) return formatUnit(1_000_000n, 'M');
  if (absMajor >= 1_000n) return formatUnit(1_000n, 'k');
  return null;
}

export function formatCurrencyMinor(
  amountMinor: bigint | string,
  options: FormatCurrencyMinorOptions = {}
): string {
  const code = (options.currencyCode ?? 'INR').toUpperCase();
  const meta = CURRENCY_MAP.get(code) ?? {
    code,
    symbol: `${code} `,
    name: code,
    decimals: 2,
    defaultNumberFormat: 'en-US' as const,
  };

  if (options.privacyMasked) {
    return `${meta.symbol}•••••`;
  }

  const minor = parseLosslessBigInt(amountMinor);
  const isNegative = minor < 0n;
  const absMinor = isNegative ? -minor : minor;

  const numberFormat: NumberFormatLocale = options.numberFormat ?? meta.defaultNumberFormat;
  const thousandSep = numberFormat === 'de-DE' ? '.' : ',';
  const decimalSep = numberFormat === 'de-DE' ? ',' : '.';
  const omitZeroDecimals = options.omitZeroDecimals ?? true;

  const divisor = 10n ** BigInt(meta.decimals);
  const whole = absMinor / divisor;
  const frac = absMinor % divisor;

  const sign = isNegative ? '-' : options.showSign && minor > 0n ? '+' : '';

  if (options.compact) {
    const compactVal = formatCompactMajor(whole, numberFormat, decimalSep);
    if (compactVal !== null) {
      return `${sign}${meta.symbol}${compactVal}`;
    }
  }

  const intStr = whole.toString();
  const groupedInt =
    numberFormat === 'en-IN'
      ? groupDigitsIndian(intStr, thousandSep)
      : groupDigitsStandard(intStr, thousandSep);

  if (meta.decimals === 0 || (omitZeroDecimals && frac === 0n)) {
    return `${sign}${meta.symbol}${groupedInt}`;
  }

  const fracStr = frac.toString().padStart(meta.decimals, '0');
  return `${sign}${meta.symbol}${groupedInt}${decimalSep}${fracStr}`;
}
