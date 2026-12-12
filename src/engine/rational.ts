// Exact rational arithmetic on bigint numerator / denominator.
// Nothing in this file (or anywhere in the engine) touches binary floating point.

export interface Rat {
  readonly n: bigint;
  readonly d: bigint; // always > 0, gcd(n, d) = 1
}

export function gcd(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b !== 0n) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

export function rat(n: bigint, d: bigint = 1n): Rat {
  if (d === 0n) throw new RangeError('zero denominator');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return g === 1n ? { n, d } : { n: n / g, d: d / g };
}

export const ZERO: Rat = { n: 0n, d: 1n };
export const ONE: Rat = { n: 1n, d: 1n };
export const TEN: Rat = { n: 10n, d: 1n };
export const HUNDRED: Rat = { n: 100n, d: 1n };

export const add = (a: Rat, b: Rat): Rat => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Rat, b: Rat): Rat => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Rat, b: Rat): Rat => rat(a.n * b.n, a.d * b.d);
export const div = (a: Rat, b: Rat): Rat => rat(a.n * b.d, a.d * b.n);
export const neg = (a: Rat): Rat => ({ n: -a.n, d: a.d });
export const abs = (a: Rat): Rat => (a.n < 0n ? { n: -a.n, d: a.d } : a);
export const isZero = (a: Rat): boolean => a.n === 0n;
export const isNeg = (a: Rat): boolean => a.n < 0n;
export const isInt = (a: Rat): boolean => a.d === 1n;
export const eq = (a: Rat, b: Rat): boolean => a.n === b.n && a.d === b.d;

export function cmp(a: Rat, b: Rat): number {
  const l = a.n * b.d;
  const r = b.n * a.d;
  return l < r ? -1 : l > r ? 1 : 0;
}

/** Largest integer <= a. */
export function floor(a: Rat): bigint {
  const q = a.n / a.d; // truncates toward zero
  return a.n < 0n && q * a.d !== a.n ? q - 1n : q;
}

/** Smallest integer >= a. */
export function ceil(a: Rat): bigint {
  const q = a.n / a.d;
  return a.n > 0n && q * a.d !== a.n ? q + 1n : q;
}

export function powInt(a: Rat, e: bigint): Rat {
  if (e === 0n) return ONE;
  if (e < 0n) {
    if (a.n === 0n) throw new RangeError('zero to a negative power');
    return powInt(rat(a.d, a.n), -e);
  }
  // n and d stay coprime under powers, so no gcd pass is needed.
  return { n: a.n ** e, d: a.d ** e };
}

export function pow10(k: number): bigint {
  return 10n ** BigInt(k);
}

/** Integer square root: the largest s with s*s <= v (v >= 0). */
export function isqrt(v: bigint): bigint {
  if (v < 0n) throw new RangeError('square root of a negative number');
  if (v < 2n) return v;
  // Newton's method on integers, starting from a power of two above the root.
  let x = 1n << BigInt((v.toString(2).length + 1) >> 1);
  for (;;) {
    const y = (x + v / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

/** Exact square root if a is the square of a rational, otherwise null. */
export function sqrtExact(a: Rat): Rat | null {
  if (a.n < 0n) return null;
  const sn = isqrt(a.n);
  if (sn * sn !== a.n) return null;
  const sd = isqrt(a.d);
  if (sd * sd !== a.d) return null;
  return { n: sn, d: sd };
}

/**
 * Square root rounded down to `digits` decimal places past the leading scale
 * of the value. The result is a rational approximation and callers must flag
 * it as inexact.
 */
export function sqrtApprox(a: Rat, digits: number): Rat {
  if (a.n < 0n) throw new RangeError('square root of a negative number');
  // sqrt(n/d) = sqrt(n*d) / d ; scale by 10^(2k) for k extra digits.
  const k = pow10(digits);
  const s = isqrt(a.n * a.d * k * k);
  return rat(s, a.d * k);
}

export type RoundMode = 'nearest' | 'up' | 'down';

/**
 * Round to a whole multiple of `step` (> 0).
 * nearest: ties go away from zero. up: away from zero (never short).
 * down: toward zero.
 */
export function roundToStep(x: Rat, step: Rat, mode: RoundMode): Rat {
  if (step.n <= 0n) throw new RangeError('step must be positive');
  const q = div(abs(x), step);
  let k: bigint;
  if (mode === 'up') k = ceil(q);
  else if (mode === 'down') k = floor(q);
  else k = floor(add(q, { n: 1n, d: 2n }));
  const r = mul({ n: k, d: 1n }, step);
  return x.n < 0n ? neg(r) : r;
}

/** Parse plain decimal text such as "12", "12.5", ".5", "1,200.25". Null if not a number. */
export function parseDecimal(text: string): Rat | null {
  const t = text.replace(/,/g, '');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const dot = t.indexOf('.');
  if (dot < 0) return { n: BigInt(t), d: 1n };
  const whole = t.slice(0, dot);
  const fracDigits = t.slice(dot + 1);
  return rat(BigInt((whole || '0') + fracDigits), pow10(fracDigits.length));
}

/** True when a has a finite decimal expansion (denominator has only factors 2 and 5). */
export function isTerminating(a: Rat): boolean {
  let d = a.d;
  while (d % 2n === 0n) d /= 2n;
  while (d % 5n === 0n) d /= 5n;
  return d === 1n;
}

/** Number of decimal places needed to write a terminating rational exactly. */
export function decimalPlaces(a: Rat): number {
  let d = a.d;
  let places = 0;
  while (d !== 1n) {
    if (d % 10n === 0n) d /= 10n;
    else if (d % 2n === 0n) d /= 2n;
    else if (d % 5n === 0n) d /= 5n;
    else throw new RangeError('not a terminating decimal');
    places += 1;
  }
  return places;
}

/**
 * Decimal text for a, truncated toward zero at `places` digits after the point.
 * Trailing zeros are removed unless `fixed` is set. Uses "-" for negatives.
 */
export function toDecimal(a: Rat, places: number, fixed = false): string {
  const negative = a.n < 0n;
  const n = negative ? -a.n : a.n;
  const scale = pow10(places);
  const scaled = (n * scale) / a.d;
  let whole = (scaled / scale).toString();
  let frac = places > 0 ? (scaled % scale).toString().padStart(places, '0') : '';
  if (!fixed) frac = frac.replace(/0+$/, '');
  if (negative && (scaled !== 0n)) whole = '-' + whole;
  return frac ? whole + '.' + frac : whole;
}

/** Decimal text rounded (half away from zero) to at most `sig` significant digits. */
export function toSignificant(a: Rat, sig: number): string {
  if (a.n === 0n) return '0';
  const x = abs(a);
  // Find the decimal exponent of the leading digit.
  let exp = 0;
  const intDigits = (x.n / x.d).toString().length;
  if (x.n >= x.d) exp = intDigits - 1;
  else {
    let t = x;
    while (cmp(t, ONE) < 0) {
      t = mul(t, TEN);
      exp -= 1;
    }
  }
  const places = sig - 1 - exp;
  const step = places >= 0 ? rat(1n, pow10(places)) : rat(pow10(-places), 1n);
  const r = roundToStep(a, step, 'nearest');
  return toDecimal(r, places > 0 ? places : 0);
}

export function ratToString(a: Rat): string {
  return a.d === 1n ? a.n.toString() : a.n.toString() + '/' + a.d.toString();
}
