// Property tests: random inputs, checked against an independent oracle that
// knows nothing about fractions. The oracle works in whole nanometres
// (1 inch = 25,400,000 nm exactly; 1/64 inch = 396,875 nm), so every length
// used here is a plain integer and ordinary bigint arithmetic is the truth.

import { describe, expect, test } from 'vitest';
import { calculate, formatQuantity, parseStep, EMPTY_ENV, rat, mul, eq, sub, abs, cmp, ratToString, type Rat } from '../src/engine';

const NM_PER_INCH = 25_400_000n;
const NM_PER_64TH = 396_875n;
const NM_PER_MM = 1_000_000n;
const NM_PER_M = 1_000_000_000n;

// A small deterministic generator, so failures can be reproduced.
function makeRandom(seed: bigint) {
  let state = seed;
  const next = (): bigint => {
    state = (state * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n);
    return state >> 33n;
  };
  return {
    int: (lo: number, hi: number): number => lo + Number(next() % BigInt(hi - lo + 1)),
    pick: <T>(items: T[]): T => items[Number(next() % BigInt(items.length))],
  };
}

interface Sample {
  text: string;
  nm: bigint;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** A random length written the way people write them, with its size in nm. */
function randomLength(r: ReturnType<typeof makeRandom>): Sample {
  const kind = r.int(0, 9);
  if (kind <= 5) {
    const feet = r.int(0, 40);
    const inches = r.int(0, 11);
    const sixtyFourths = r.pick([0, 0, 32, 16, 48, 8, 24, 40, 56, r.int(1, 63)]);
    const nm = BigInt(feet * 12 + inches) * NM_PER_INCH + BigInt(sixtyFourths) * NM_PER_64TH;
    const g = gcd(sixtyFourths, 64);
    const frac = sixtyFourths ? `${sixtyFourths / g}/${64 / g}` : '';
    const style = r.int(0, 6);
    let text: string;
    if (style === 0) text = `${feet}'${inches}${frac ? ' ' + frac : ''}"`;
    else if (style === 1) text = `${feet}'-${inches}${frac ? ' ' + frac : ''}"`;
    else if (style === 2) text = `${feet} ft ${inches}${frac ? ' ' + frac : ''} in`;
    else if (style === 3) text = `${feet}'${inches}${frac ? '-' + frac : ''}"`;
    else if (style === 4) text = `${feet}’ ${inches}${frac ? ' ' + frac : ''}”`;
    else if (style === 5) text = `${feet}' ${inches}"${frac ? ' ' + frac : ''}`;
    else text = `${feet * 12 + inches}${frac ? ' ' + frac : ''}"`;
    return { text, nm };
  }
  if (kind === 6) {
    const mm = r.int(0, 20000);
    return { text: `${mm}mm`, nm: BigInt(mm) * NM_PER_MM };
  }
  if (kind === 7) {
    const thousandths = r.int(0, 20000);
    const text = `${Math.floor(thousandths / 1000)}.${String(thousandths % 1000).padStart(3, '0')} m`;
    return { text, nm: BigInt(thousandths) * NM_PER_MM };
  }
  if (kind === 8) {
    const tenths = r.int(0, 9999);
    return { text: `${Math.floor(tenths / 10)}.${tenths % 10}cm`, nm: BigInt(tenths) * NM_PER_MM };
  }
  const hundredthsFt = r.int(0, 4000);
  // 0.01 ft = 3,048,000 nm
  return { text: `${Math.floor(hundredthsFt / 100)}.${String(hundredthsFt % 100).padStart(2, '0')} ft`, nm: BigInt(hundredthsFt) * 3_048_000n };
}

/** The engine's value (metres^dim) as nm^dim, which must be a whole number here. */
function toNm(r: Rat, dim: number): Rat {
  return mul(r, rat(NM_PER_M ** BigInt(dim)));
}

function value(src: string) {
  const c = calculate(src, EMPTY_ENV);
  if (c.error || !c.value) throw new Error(`${src} → ${c.error?.message}`);
  return c.value;
}

const RUNS = 400;

describe('against a nanometre integer oracle', () => {
  test('sums and differences of mixed imperial and metric lengths', () => {
    const r = makeRandom(1n);
    for (let i = 0; i < RUNS; i += 1) {
      const count = r.int(1, 6);
      let text = '';
      let nm = 0n;
      for (let k = 0; k < count; k += 1) {
        const s = randomLength(r);
        const minus = k > 0 && r.int(0, 2) === 0;
        if (k > 0) text += r.pick(minus ? [' - ', ' − '] : [' + ', '+', ' +']);
        text += s.text;
        nm += minus ? -s.nm : s.nm;
      }
      const v = value(text);
      expect(v.dim, text).toBe(1);
      expect(v.approx, text).toBe(false);
      expect(ratToString(toNm(v.r, 1)), text).toBe(nm.toString());
    }
  });

  test('areas and volumes', () => {
    const r = makeRandom(2n);
    for (let i = 0; i < RUNS; i += 1) {
      const a = randomLength(r);
      const b = randomLength(r);
      const c = randomLength(r);
      const times = r.pick([' x ', ' × ', ' * ', 'x']);
      const area = value(`${a.text}${times}${b.text}`);
      expect(area.dim).toBe(2);
      expect(ratToString(toNm(area.r, 2))).toBe((a.nm * b.nm).toString());
      const vol = value(`${a.text}${times}${b.text}${times}${c.text}`);
      expect(vol.dim).toBe(3);
      expect(ratToString(toNm(vol.r, 3))).toBe((a.nm * b.nm * c.nm).toString());
      // (a + b) × c, with brackets
      const mixed = value(`(${a.text} + ${b.text}) x ${c.text}`);
      expect(ratToString(toNm(mixed.r, 2))).toBe(((a.nm + b.nm) * c.nm).toString());
    }
  });

  test('scaling, percentages and unitless numbers', () => {
    const r = makeRandom(3n);
    for (let i = 0; i < RUNS; i += 1) {
      const a = randomLength(r);
      const k = r.int(1, 50);
      expect(ratToString(toNm(value(`${a.text} x ${k}`).r, 1))).toBe((a.nm * BigInt(k)).toString());
      expect(ratToString(toNm(value(`${k} x ${a.text} / ${k}`).r, 1))).toBe(a.nm.toString());
      // + p%  is  × (100 + p) / 100; compare in hundredths of a nanometre.
      const p = r.int(0, 60);
      const withWaste = value(`${a.text} + ${p}%`);
      expect(ratToString(mul(toNm(withWaste.r, 1), rat(100n)))).toBe((a.nm * BigInt(100 + p)).toString());
      // A bare number takes the unit of the rest of the sum.
      const mm = r.int(0, 5000);
      const extra = r.int(0, 500);
      const sum = calculate(`${mm}mm + ${extra}`, EMPTY_ENV);
      expect(ratToString(toNm(sum.value!.r, 1))).toBe((BigInt(mm + extra) * NM_PER_MM).toString());
      expect(sum.assumptions.map((x) => x.unit)).toEqual(['mm']);
    }
  });

  test('Pythagorean triples come out exact', () => {
    const r = makeRandom(4n);
    for (let i = 0; i < RUNS; i += 1) {
      const m = r.int(2, 40);
      const n = r.int(1, m - 1);
      const a = m * m - n * n;
      const b = 2 * m * n;
      const c = m * m + n * n;
      const v = value(`sqrt(${a}'^2 + ${b}'^2)`);
      expect(v.approx).toBe(false);
      expect(ratToString(toNm(v.r, 1))).toBe((BigInt(c) * 12n * NM_PER_INCH).toString());
    }
  });

  test('rounding to a tape step matches integer rounding', () => {
    const r = makeRandom(5n);
    const steps: [string, bigint][] = [['1/2', 32n], ['1/4', 16n], ['1/8', 8n], ['1/16', 4n], ['1/32', 2n], ['1/64', 1n]];
    for (let i = 0; i < RUNS; i += 1) {
      // Any whole number of nanometres up to ~60 ft: usually not on a tape mark.
      const nm = BigInt(r.int(0, 18_000_000)) * 1000n + BigInt(r.int(0, 999));
      const v = { r: rat(nm, NM_PER_M), dim: 1, approx: false, fams: [] };
      const [stepText, per64] = r.pick(steps);
      const stepNm = per64 * NM_PER_64TH;
      const step = parseStep(stepText, 'ftin')!;
      const want = {
        nearest: ((2n * nm + stepNm) / (2n * stepNm)) * stepNm,
        down: (nm / stepNm) * stepNm,
        up: ((nm + stepNm - 1n) / stepNm) * stepNm,
      };
      for (const mode of ['nearest', 'down', 'up'] as const) {
        const f = formatQuantity(v, 'ftin', step, mode);
        // f.shown is in inches
        expect(ratToString(mul(f.shown, rat(NM_PER_INCH))), `${nm} nm ${stepText} ${mode}`).toBe(want[mode].toString());
        expect(f.exact).toBe(want[mode] === nm);
        // What is shown must read back as exactly the rounded value.
        const back = value(f.plain);
        expect(ratToString(toNm(back.r, 1))).toBe(want[mode].toString());
        const backCad = value(f.cad);
        expect(ratToString(toNm(backCad.r, 1))).toBe(want[mode].toString());
      }
    }
  });

  test('rounding to a metric step matches integer rounding', () => {
    const r = makeRandom(6n);
    const steps: [string, bigint][] = [['10', 10_000_000n], ['5', 5_000_000n], ['1', 1_000_000n], ['0.5', 500_000n], ['0.1', 100_000n]];
    for (let i = 0; i < RUNS; i += 1) {
      const s = randomLength(r);
      const v = value(s.text);
      const [stepText, stepNm] = r.pick(steps);
      const step = parseStep(stepText, 'dec')!;
      const want = {
        nearest: ((2n * s.nm + stepNm) / (2n * stepNm)) * stepNm,
        down: (s.nm / stepNm) * stepNm,
        up: ((s.nm + stepNm - 1n) / stepNm) * stepNm,
      };
      for (const mode of ['nearest', 'down', 'up'] as const) {
        const f = formatQuantity(v, 'mm', step, mode);
        expect(ratToString(mul(f.shown, rat(NM_PER_MM))), `${s.text} ${stepText} ${mode}`).toBe(want[mode].toString());
        expect(f.exact).toBe(want[mode] === s.nm);
        // The number-only copy is the same value written in decimal.
        const tenths = want[mode] / 100_000n;
        const digits = `${tenths / 10n}${tenths % 10n === 0n ? '' : '.' + (tenths % 10n)}`;
        expect(f.number).toBe(digits);
        expect(f.plain).toBe(digits + ' mm');
      }
    }
  });

  test('decimal inches agree with long division', () => {
    const r = makeRandom(7n);
    const step = parseStep('0.001', 'dec')!;
    for (let i = 0; i < RUNS; i += 1) {
      const s = randomLength(r);
      const f = formatQuantity(value(s.text), 'in', step, 'nearest');
      // thousandths of an inch, rounded half up, using integers only
      const thousandths = (2n * s.nm * 1000n + NM_PER_INCH) / (2n * NM_PER_INCH);
      const whole = thousandths / 1000n;
      const frac = (thousandths % 1000n).toString().padStart(3, '0').replace(/0+$/, '');
      expect(f.number, s.text).toBe(frac ? `${whole}.${frac}` : `${whole}`);
    }
  });

  test('nearest rounding is never off by more than half a step', () => {
    const r = makeRandom(8n);
    const step = parseStep('1/16', 'ftin')!;
    const half = rat(1n, 32n);
    for (let i = 0; i < RUNS; i += 1) {
      const a = randomLength(r);
      const k = r.int(2, 9);
      const v = value(`${a.text} / ${k}`);
      const f = formatQuantity(v, 'ftin', step, 'nearest');
      expect(cmp(abs(f.delta), half)).toBeLessThanOrEqual(0);
      expect(f.exact).toBe(eq(sub(f.shown, f.delta), f.shown));
      const up = formatQuantity(v, 'ftin', step, 'up');
      const down = formatQuantity(v, 'ftin', step, 'down');
      expect(up.delta.n >= 0n).toBe(true);
      expect(down.delta.n <= 0n).toBe(true);
    }
  });
});
