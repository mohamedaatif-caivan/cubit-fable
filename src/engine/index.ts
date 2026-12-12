// Public surface of the calculation engine. No UI code, no dependencies,
// and no binary floating point anywhere below this line.

import { Rat, rat, ratToString } from './rational';
import { parse, Parsed, Target, ParseOptions } from './parser';
import { evaluate, firstTyped, Quantity, Env, Assumption, RefUse } from './evaluate';
import { DisplayId, display } from './format';
import { readBack, RPart, targetLabel } from './read';
import { Family, UnitId, unitOf, dimName } from './units';
import { CalcError } from './parser';

export * from './rational';
export * from './units';
export * from './format';
export type { Quantity, Env, Assumption, RefUse } from './evaluate';
export type { RPart } from './read';
export { readText } from './read';
export type { Tok } from './lexer';
export type { Parsed, Target, Node, ParseOptions } from './parser';

export interface CalcIssue {
  message: string;
  s: number;
  e: number;
  /** The input just stops early; the user is probably still typing. */
  incomplete: boolean;
  /** Units that would settle it if added to the marked number. */
  fixes: UnitId[];
}

export interface Calculation {
  src: string;
  parsed: Parsed;
  /** Nothing but spaces (or only a note). */
  empty: boolean;
  value: Quantity | null;
  /** The unit asked for with "to ...". */
  to: DisplayId | null;
  /** The unit the user started typing in. */
  typed: DisplayId | null;
  assumptions: Assumption[];
  refs: RefUse[];
  /** The expression as understood, for display. */
  read: RPart[];
  /** "@name = ..." asks to save the answer under this name. */
  assign: string | null;
  note: string;
  error: CalcIssue | null;
}

function targetDisplay(t: Target): DisplayId {
  if (t.kind === 'ftin') return 'ftin';
  if (t.kind === 'infrac') return 'infrac';
  return t.unit;
}

function typedDisplay(family: Family, style: string, dim: number): DisplayId | null {
  if (dim === 1 && family === 'ft') return style === 'ft' ? 'ft' : 'ftin';
  if (dim === 1 && family === 'in') return style === 'in' ? 'in' : 'infrac';
  const u = unitOf(family, dim);
  return u ? u.id : null;
}

export function calculate(src: string, env: Env, opts: ParseOptions = {}): Calculation {
  const parsed = parse(src, opts);
  const out: Calculation = {
    src, parsed, empty: parsed.empty, value: null, to: null, typed: null,
    assumptions: [], refs: [], read: [], assign: parsed.assign, note: parsed.note, error: null,
  };
  const fail = (err: CalcError) => {
    out.error = { message: err.message, s: err.s, e: err.e, incomplete: err.incomplete, fixes: err.fixes };
  };
  if (parsed.error) {
    fail(parsed.error);
    return out;
  }
  if (!parsed.ast) return out;
  try {
    const res = evaluate(parsed.ast, env);
    out.assumptions = res.assumptions;
    out.refs = res.refs;
    out.read = readBack(parsed.ast, res.assumptions, parsed.assign, parsed.target);
    if (parsed.target) {
      const to = targetDisplay(parsed.target);
      if (display(to).dim !== res.value.dim) {
        throw new CalcError(
          'Can’t convert ' + dimName(res.value.dim) + ' to ' + targetLabel(parsed.target) +
            (res.value.dim === 0 ? '. Give the number a unit first.' : ''),
          parsed.ts, parsed.te,
        );
      }
      out.to = to;
    }
    const first = firstTyped(parsed.ast);
    if (first && first.family) out.typed = typedDisplay(first.family, first.style, res.value.dim);
    out.value = res.value;
  } catch (err) {
    if (!(err instanceof CalcError)) throw err;
    if (out.read.length === 0) out.read = readBack(parsed.ast, [], parsed.assign, parsed.target);
    fail(err);
  }
  return out;
}

/** A quantity in a form that survives JSON. */
export interface PackedQuantity {
  n: string;
  d: string;
  dim: number;
  approx?: boolean;
  fams?: string[];
  /** The unit it was last shown in (a display hint; the engine ignores it). */
  disp?: string;
}

export function pack(q: Quantity): PackedQuantity {
  const p: PackedQuantity = { n: q.r.n.toString(), d: q.r.d.toString(), dim: q.dim };
  if (q.approx) p.approx = true;
  if (q.fams.length) p.fams = q.fams.slice();
  return p;
}

const FAMILIES: Family[] = ['in', 'ft', 'yd', 'mm', 'cm', 'm', 'L'];

export function unpack(p: PackedQuantity): Quantity {
  if (!/^-?\d+$/.test(p.n) || !/^\d+$/.test(p.d) || /^0+$/.test(p.d)) throw new RangeError('bad stored value');
  const dim = p.dim;
  if (!Number.isInteger(dim)) throw new RangeError('bad stored value');
  const r: Rat = rat(BigInt(p.n), BigInt(p.d));
  const fams = (p.fams ?? []).filter((f): f is Family => (FAMILIES as string[]).includes(f));
  return { r, dim, approx: !!p.approx, fams };
}

export { ratToString };
export const ENGINE_VERSION = 1;
export const EMPTY_ENV: Env = { ans: null, mem: null, vars: {} };
export { CalcError } from './parser';
