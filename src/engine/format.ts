// Turning an exact quantity into something to read or copy. This is the only
// place values are rounded, and every result says whether it is exact.

import {
  Rat, rat, div, sub, abs, eq, floor, isZero, isTerminating, decimalPlaces,
  roundToStep, toDecimal, parseDecimal, pow10, RoundMode,
} from './rational';
import { Quantity } from './evaluate';
import { UnitId, unit } from './units';

export type DisplayId =
  | 'ftin' | 'infrac' | 'ft' | 'in' | 'yd' | 'm' | 'cm' | 'mm'
  | 'ft2' | 'in2' | 'yd2' | 'm2' | 'cm2' | 'mm2'
  | 'ft3' | 'in3' | 'yd3' | 'm3' | 'L' | 'cm3' | 'mm3'
  | 'num' | 'other';

export interface Display {
  id: DisplayId;
  dim: number;
  /** The unit the number is expressed in (null for plain numbers). */
  unit: UnitId | null;
  /** ftin: 5' 6 1/2"   frac: 66 1/2"   dec: 5.542 ft */
  kind: 'ftin' | 'frac' | 'dec';
  /** Short label, e.g. "ft-in". */
  label: string;
  /** Full name for settings. */
  name: string;
  /** Default rounding step, as text. */
  step: string;
  /** Shown by default. */
  on: boolean;
}

const D = (
  id: DisplayId, dim: number, u: UnitId | null, kind: Display['kind'],
  label: string, name: string, step: string, on: boolean,
): Display => ({ id, dim, unit: u, kind, label, name, step, on });

export const DISPLAYS: Display[] = [
  D('ftin', 1, 'in', 'ftin', 'ft-in', 'Feet and inches', '1/16', true),
  D('infrac', 1, 'in', 'frac', 'in', 'Inches with fractions', '1/16', true),
  D('ft', 1, 'ft', 'dec', 'ft', 'Decimal feet', '0.001', true),
  D('in', 1, 'in', 'dec', 'in', 'Decimal inches', '0.001', false),
  D('yd', 1, 'yd', 'dec', 'yd', 'Yards', '0.001', false),
  D('m', 1, 'm', 'dec', 'm', 'Metres', '0.001', true),
  D('cm', 1, 'cm', 'dec', 'cm', 'Centimetres', '0.1', false),
  D('mm', 1, 'mm', 'dec', 'mm', 'Millimetres', '1', true),
  D('ft2', 2, 'ft2', 'dec', 'ft²', 'Square feet', '0.01', true),
  D('in2', 2, 'in2', 'dec', 'in²', 'Square inches', '0.01', false),
  D('yd2', 2, 'yd2', 'dec', 'yd²', 'Square yards', '0.01', false),
  D('m2', 2, 'm2', 'dec', 'm²', 'Square metres', '0.001', true),
  D('cm2', 2, 'cm2', 'dec', 'cm²', 'Square centimetres', '0.1', false),
  D('mm2', 2, 'mm2', 'dec', 'mm²', 'Square millimetres', '1', false),
  D('ft3', 3, 'ft3', 'dec', 'ft³', 'Cubic feet', '0.01', true),
  D('in3', 3, 'in3', 'dec', 'in³', 'Cubic inches', '0.01', false),
  D('yd3', 3, 'yd3', 'dec', 'yd³', 'Cubic yards', '0.01', true),
  D('m3', 3, 'm3', 'dec', 'm³', 'Cubic metres', '0.001', true),
  D('L', 3, 'L', 'dec', 'L', 'Litres', '0.1', false),
  D('cm3', 3, 'cm3', 'dec', 'cm³', 'Cubic centimetres', '1', false),
  D('mm3', 3, 'mm3', 'dec', 'mm³', 'Cubic millimetres', '1', false),
  D('num', 0, null, 'dec', '', 'Plain number', '0.0001', true),
];
const OTHER: Display = D('other', 0, null, 'dec', '', 'Other', '0.0001', true);

export function display(id: DisplayId): Display {
  if (id === 'other') return OTHER;
  const d = DISPLAYS.find((x) => x.id === id);
  if (!d) throw new RangeError('unknown display ' + id);
  return d;
}

export function isDisplayId(id: string): id is DisplayId {
  return id === 'other' || DISPLAYS.some((d) => d.id === id);
}

export function displaysFor(dim: number): Display[] {
  return DISPLAYS.filter((d) => d.dim === dim);
}

/** Parse a rounding step such as "1/16", "0.001" or "5". Null if unusable. */
export function parseStep(text: string, kind: Display['kind']): Rat | null {
  const t = text.trim();
  let r: Rat | null = null;
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(t);
  if (m) {
    if (/^0+$/.test(m[2])) return null;
    r = rat(BigInt(m[1]), BigInt(m[2]));
  } else {
    r = parseDecimal(t);
  }
  if (!r || r.n <= 0n) return null;
  // A decimal display needs a step that can be written as a decimal.
  if (kind === 'dec' && !isTerminating(r)) return null;
  return r;
}

export type FPart =
  | { t: 'sign' }
  | { t: 'num'; v: string }
  | { t: 'frac'; n: string; d: string }
  | { t: 'unit'; v: string; tick: boolean }
  | { t: 'gap' };

export interface Formatted {
  id: DisplayId;
  /** False when the shown value is not exactly the real value. */
  exact: boolean;
  /** Pieces for rich display (stacked fractions and so on). */
  parts: FPart[];
  /** Plain ASCII text as shown: 5' 6 1/2"   1689 mm   168 ft² */
  plain: string;
  /** Just the number, for a spreadsheet cell: 66.5   1689   168 */
  number: string;
  /** For a CAD command line: 5'6-1/2"   66-1/2"   1689 */
  cad: string;
  /** Unit symbol used for `number`, e.g. "in". */
  unitSymbol: string;
  /** Shown value minus real value, in the display unit. */
  delta: Rat;
  /** The rounded value in the display unit. */
  shown: Rat;
}

function group(intText: string): string {
  if (intText.length < 5) return intText;
  let out = '';
  for (let i = 0; i < intText.length; i += 1) {
    if (i > 0 && (intText.length - i) % 3 === 0) out += ',';
    out += intText[i];
  }
  return out;
}

const MAX_PLACES = 10;

/** Decimal text for a value, exact when it terminates within MAX_PLACES. */
function decimalText(r: Rat): string {
  if (isTerminating(r)) {
    const places = decimalPlaces(r);
    if (places <= MAX_PLACES) return toDecimal(r, places);
  }
  return toDecimal(roundToStep(r, rat(1n, pow10(MAX_PLACES)), 'nearest'), MAX_PLACES);
}

function superscript(n: number): string {
  const map: Record<string, string> = {
    '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  };
  return n.toString().split('').map((c) => map[c] ?? c).join('');
}

/**
 * Format `q` in the display `id`, rounded to a multiple of `step`
 * (inches for ft-in and fractional inches, otherwise the display's own unit).
 */
export function formatQuantity(q: Quantity, id: DisplayId, step: Rat, mode: RoundMode): Formatted {
  const d = id === 'other' ? { ...OTHER, dim: q.dim } : display(id);
  if (d.dim !== q.dim) throw new RangeError('display ' + id + ' does not fit this value');
  const factor = d.unit ? unit(d.unit).factor : rat(1n);
  const x = div(q.r, factor);
  const shown = roundToStep(x, step, mode);
  const exact = eq(shown, x) && !q.approx;
  const delta = sub(shown, x);
  const negative = shown.n < 0n;
  const a = abs(shown);
  const parts: FPart[] = [];
  if (negative) parts.push({ t: 'sign' });
  const minus = negative ? '-' : '';

  if (d.kind === 'dec') {
    const text = decimalText(a);
    const dot = text.indexOf('.');
    const pretty = dot < 0 ? group(text) : group(text.slice(0, dot)) + text.slice(dot);
    let symbol = d.unit ? unit(d.unit).symbol : '';
    if (id === 'other') symbol = 'm' + superscript(q.dim);
    parts.push({ t: 'num', v: pretty });
    if (symbol) parts.push({ t: 'unit', v: symbol, tick: false });
    const number = minus + text;
    return {
      id, exact, parts, delta, shown,
      plain: symbol ? number + ' ' + symbol : number,
      number, cad: number, unitSymbol: symbol,
    };
  }

  // Tape formats: whole inches plus a fraction in lowest terms.
  const feet = d.kind === 'ftin' ? floor(div(a, rat(12n))) : 0n;
  const inches = sub(a, rat(feet * 12n));
  const whole = floor(inches);
  const frac = sub(inches, rat(whole));
  const hasFrac = !isZero(frac);
  const fn = frac.n.toString();
  const fd = frac.d.toString();

  let plain = minus;
  let cad = minus;
  if (feet > 0n) {
    parts.push({ t: 'num', v: group(feet.toString()) }, { t: 'unit', v: '′', tick: true }, { t: 'gap' });
    plain += feet.toString() + "' ";
    cad += feet.toString() + "'";
  }
  const showWhole = feet > 0n || whole > 0n || !hasFrac;
  if (showWhole) parts.push({ t: 'num', v: whole.toString() });
  if (hasFrac) parts.push({ t: 'frac', n: fn, d: fd });
  parts.push({ t: 'unit', v: '″', tick: true });
  if (showWhole) {
    plain += whole.toString() + (hasFrac ? ' ' + fn + '/' + fd : '') + '"';
    cad += whole.toString() + (hasFrac ? '-' + fn + '/' + fd : '') + '"';
  } else {
    plain += fn + '/' + fd + '"';
    cad += fn + '/' + fd + '"';
  }
  return {
    id, exact, parts, delta, shown, plain, cad,
    number: minus + decimalText(a),
    unitSymbol: 'in',
  };
}

/** The value expressed in a unit, unrounded, e.g. for a spreadsheet export. */
export function valueIn(q: Quantity, id: DisplayId): Rat {
  const d = display(id);
  return d.unit ? div(q.r, unit(d.unit).factor) : q.r;
}
