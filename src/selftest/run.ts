import {
  calculate, formatQuantity, parseStep, display, unit, rat, mul, eq, ratToString,
  type Env, type Quantity, type Rat,
} from '../engine';
import { CASES, type Case } from './cases';

function q(n: bigint, d: bigint, unitId: 'ft' | 'in' | 'ft2', dim: number): Quantity {
  return { r: mul(rat(n, d), unit(unitId).factor), dim, approx: false, fams: [unit(unitId).family] };
}

/** The saved values the hand-checked cases refer to. */
export function caseEnv(): Env {
  return {
    ans: q(10n, 1n, 'ft', 1),
    mem: q(2n, 1n, 'ft2', 2),
    vars: {
      A: q(3n, 1n, 'ft', 1),
      wall: q(777n, 8n, 'in', 1), // 8' 1 1/8" = 97 1/8"
    },
  };
}

function parseFraction(text: string): Rat {
  const [n, d] = text.split('/');
  return rat(BigInt(n), d ? BigInt(d) : 1n);
}

/** Runs one case. Returns null when it passes, otherwise what went wrong. */
export function runCase(c: Case, env: Env = caseEnv()): string | null {
  const calc = calculate(c.input, env);

  if (c.error) {
    if (!calc.error) return 'should have been refused';
    if (typeof c.error === 'string' && !calc.error.message.includes(c.error)) {
      return 'wrong reason: ' + calc.error.message;
    }
    if (c.at && (calc.error.s !== c.at[0] || calc.error.e !== c.at[1])) {
      return 'error points at ' + calc.error.s + '–' + calc.error.e;
    }
    return null;
  }
  if (calc.error || !calc.value) return 'refused: ' + (calc.error?.message ?? 'no value');
  const value = calc.value;

  if (c.value) {
    const [frac, unitId] = c.value;
    const dim = unitId === 'num' ? 0 : unit(unitId).dim;
    const factor = unitId === 'num' ? rat(1n) : unit(unitId).factor;
    const want = mul(parseFraction(frac), factor);
    if (value.dim !== dim) return 'wrong kind of value (dimension ' + value.dim + ')';
    if (!eq(value.r, want)) return 'got ' + ratToString(value.r) + ' m, wanted ' + ratToString(want) + ' m';
    if (value.approx) return 'should be exact';
  }
  if (c.assumes) {
    const got = calc.assumptions.map((a) => a.unit).join(',');
    if (got !== c.assumes.join(',')) return 'assumed units: ' + (got || 'none');
  }
  if (c.to !== undefined && calc.to !== c.to) return 'converts to ' + calc.to;
  if (c.typed !== undefined && calc.typed !== c.typed) return 'typed unit ' + calc.typed;
  if (c.show) {
    const [as, stepText, mode, text, exact] = c.show;
    const step = parseStep(stepText, display(as).kind);
    if (!step) return 'bad step in case';
    const f = formatQuantity(value, as, step, mode);
    if (f.plain !== text) return 'shows ' + f.plain;
    if (f.exact !== exact) return f.exact ? 'marked exact but is rounded' : 'marked rounded but is exact';
    if (c.cad !== undefined && f.cad !== c.cad) return 'CAD copy is ' + f.cad;
    if (c.number !== undefined && f.number !== c.number) return 'number copy is ' + f.number;
  }
  return null;
}

export interface SelfTestReport {
  total: number;
  failures: { input: string; why: string }[];
}

export function runSelfTest(): SelfTestReport {
  const failures: SelfTestReport['failures'] = [];
  for (const c of CASES) {
    let why: string | null;
    try {
      why = runCase(c);
    } catch (err) {
      why = 'crashed: ' + (err instanceof Error ? err.message : String(err));
    }
    if (why) failures.push({ input: c.input, why });
  }
  return { total: CASES.length, failures };
}
