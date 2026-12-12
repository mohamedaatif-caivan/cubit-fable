// Evaluates a parsed expression exactly. Every value is a rational number of
// metres^dim; nothing here rounds, except square roots of non-squares and pi,
// which are flagged as approximate.

import { Rat, rat, add, sub, mul, div, neg, isZero, powInt, sqrtExact, sqrtApprox, pow10, ONE, HUNDRED } from './rational';
import { Node, CalcError } from './parser';
import { Family, UnitId, unitOf, dimName } from './units';

export interface Quantity {
  /** Size in metres^dim. */
  r: Rat;
  /** 0 plain number, 1 length, 2 area, 3 volume. */
  dim: number;
  /** True when the value came through a rounded step (irrational root, pi). */
  approx: boolean;
  /** Which unit families the value was built from, in order of appearance. */
  fams: Family[];
}

export interface Env {
  ans: Quantity | null;
  mem: Quantity | null;
  vars: Record<string, Quantity>;
}

/** A number without a unit that was given the unit of the rest of its sum. */
export interface Assumption {
  s: number;
  e: number;
  unit: UnitId;
}

export interface RefUse {
  /** "ans", "mem" or "@name". */
  name: string;
  value: Quantity;
}

interface Val extends Quantity {
  /** Built only from numbers typed without a unit. */
  bare: boolean;
}

const SQRT_DIGITS = 40;
// 50 decimal places of pi.
const PI: Rat = rat(314159265358979323846264338327950288419716939937510n, pow10(50));
const LIMIT = pow10(600);
const MAX_POWER = 400n;

function union(a: Family[], b: Family[]): Family[] {
  const out = a.slice();
  for (const f of b) if (!out.includes(f)) out.push(f);
  return out;
}

function small(n: bigint): number {
  return parseInt(n.toString(), 10);
}

export interface Evaluated {
  value: Quantity;
  assumptions: Assumption[];
  refs: RefUse[];
}

export function evaluate(ast: Node, env: Env): Evaluated {
  const assumptions: Assumption[] = [];
  const refs: RefUse[] = [];

  const guard = (v: Val, at: Node): Val => {
    const n = v.r.n < 0n ? -v.r.n : v.r.n;
    if (n > LIMIT || v.r.d > LIMIT) {
      throw new CalcError('That number is too big or too fine to work with', at.s, at.e);
    }
    return v;
  };

  const useRef = (name: string, q: Quantity) => {
    if (!refs.some((r) => r.name === name)) refs.push({ name, value: q });
  };

  const adopt = (v: Val, at: Node, dim: number, fams: Family[]): Val => {
    if (fams.length === 0) {
      throw new CalcError('This number needs a unit', at.s, at.e);
    }
    if (fams.length > 1) {
      const names = fams.map((f) => unitOf(f, 1)?.symbol ?? f);
      const err = new CalcError(
        'This number has no unit, and the rest uses both ' + names.slice(0, -1).join(', ') + ' and ' +
          names[names.length - 1] + '. Give it a unit.',
        at.s, at.e,
      );
      for (const f of fams) {
        const candidate = unitOf(f, dim);
        if (candidate) err.fixes.push(candidate.id);
      }
      throw err;
    }
    const u = unitOf(fams[0], dim);
    if (!u) throw new CalcError('This number needs a unit', at.s, at.e);
    assumptions.push({ s: at.s, e: at.e, unit: u.id });
    return { r: mul(v.r, u.factor), dim, approx: v.approx, fams: [fams[0]], bare: false };
  };

  const sqrtOf = (v: Val, at: Node): Val => {
    if (v.r.n < 0n) throw new CalcError('Can’t take the square root of a negative value', at.s, at.e);
    if (v.dim % 2 !== 0) {
      throw new CalcError(
        'Can’t take the square root of ' + dimName(v.dim) + '. Square the lengths first, like sqrt(9\'^2 + 12\'^2)',
        at.s, at.e,
      );
    }
    const exact = sqrtExact(v.r);
    const dim = v.dim >> 1;
    if (exact) return { r: exact, dim, approx: v.approx, fams: v.fams, bare: v.bare };
    return { r: sqrtApprox(v.r, SQRT_DIGITS), dim, approx: true, fams: v.fams, bare: v.bare };
  };

  const power = (base: Val, exp: Val, node: Node & { t: 'bin' }): Val => {
    if (exp.dim !== 0) throw new CalcError('A power has to be a plain number', node.r.s, node.r.e);
    if (exp.approx) throw new CalcError('A power has to be an exact number', node.r.s, node.r.e);
    let b = base;
    let e = exp.r;
    if (e.d === 2n) {
      b = sqrtOf(base, node.l);
      e = rat(e.n);
    }
    if (e.d !== 1n) {
      throw new CalcError('A power has to be a whole number (or a half, for a square root)', node.r.s, node.r.e);
    }
    if (e.n > MAX_POWER || e.n < -MAX_POWER) throw new CalcError('That power is too large', node.r.s, node.r.e);
    if (e.n < 0n && isZero(b.r)) throw new CalcError('Can’t divide by zero', node.l.s, node.l.e);
    return { r: powInt(b.r, e.n), dim: b.dim * small(e.n), approx: b.approx, fams: b.fams, bare: b.bare };
  };

  const sum = (node: Node & { t: 'bin' }): Val => {
    // Flatten a + b - c + ... so a number without a unit can look at the
    // whole sum, not just its neighbour.
    const terms: { minus: boolean; node: Node }[] = [];
    let cur: Node = node;
    while (cur.t === 'bin' && (cur.op === '+' || cur.op === '-')) {
      terms.unshift({ minus: cur.op === '-', node: cur.r });
      cur = cur.l;
    }
    terms.unshift({ minus: false, node: cur });

    const percentOf = (i: number) => i > 0 && terms[i].node.t === 'pct' && terms[0].node.t !== 'pct';
    const vals: (Val | null)[] = terms.map((t, i) => (percentOf(i) ? null : ev(t.node)));

    // The dimension and unit families of the terms that do carry units.
    let dim: number | null = null;
    let fams: Family[] = [];
    vals.forEach((v, i) => {
      if (!v || (v.bare && v.dim === 0)) return;
      if (dim === null) dim = v.dim;
      else if (v.dim !== dim) {
        throw new CalcError(
          'Can’t ' + (terms[i].minus ? 'subtract ' : 'add ') + dimName(v.dim) + (terms[i].minus ? ' from ' : ' to ') + dimName(dim),
          terms[i].node.s, terms[i].node.e,
        );
      }
      fams = union(fams, v.fams);
    });
    const target = dim === null ? 0 : (dim as number);

    let total: Val | null = null;
    terms.forEach((t, i) => {
      let v = vals[i];
      if (v === null) {
        // a + 10%  means  a × 1.10
        const pct = t.node as Node & { t: 'pct' };
        const p = ev(pct.x);
        if (p.dim !== 0) throw new CalcError('A percentage has to be a plain number', pct.x.s, pct.x.e);
        const ratio = div(p.r, HUNDRED);
        const factor = t.minus ? sub(ONE, ratio) : add(ONE, ratio);
        const base = total as Val;
        total = guard({ ...base, r: mul(base.r, factor), approx: base.approx || p.approx }, node);
        return;
      }
      if (v.bare && v.dim === 0 && target !== 0) v = adopt(v, t.node, target, fams);
      if (total === null) total = v;
      else {
        const a: Val = total;
        total = guard({
          r: t.minus ? sub(a.r, v.r) : add(a.r, v.r),
          dim: a.dim,
          approx: a.approx || v.approx,
          fams: union(a.fams, v.fams),
          bare: a.bare && v.bare,
        }, node);
      }
    });
    return total as unknown as Val;
  };

  const ev = (node: Node): Val => {
    switch (node.t) {
      case 'qty':
        return {
          r: node.value, dim: node.dim, approx: false,
          fams: node.fams.slice(), bare: node.dim === 0,
        };
      case 'grp':
        return ev(node.x);
      case 'neg': {
        const v = ev(node.x);
        return { ...v, r: neg(v.r) };
      }
      case 'pct': {
        const v = ev(node.x);
        if (v.dim !== 0) throw new CalcError('A percentage has to be a plain number', node.x.s, node.x.e);
        return { r: div(v.r, HUNDRED), dim: 0, approx: v.approx, fams: [], bare: false };
      }
      case 'sqrt':
        return guard(sqrtOf(ev(node.x), node.x), node);
      case 'ref': {
        if (node.kind === 'pi') return { r: PI, dim: 0, approx: true, fams: [], bare: false };
        let q: Quantity | null | undefined;
        let label = node.name;
        if (node.kind === 'ans') {
          q = env.ans;
          if (!q) throw new CalcError('There is no previous answer yet', node.s, node.e);
        } else if (node.kind === 'mem') {
          q = env.mem;
          if (!q) throw new CalcError('Memory is empty', node.s, node.e);
        } else {
          label = '@' + node.name;
          q = Object.prototype.hasOwnProperty.call(env.vars, node.name) ? env.vars[node.name] : null;
          if (!q) throw new CalcError('Nothing is saved as @' + node.name, node.s, node.e);
        }
        useRef(label, q);
        return { r: q.r, dim: q.dim, approx: q.approx, fams: q.fams.slice(), bare: false };
      }
      case 'bin': {
        if (node.op === '+' || node.op === '-') return sum(node);
        const a = ev(node.l);
        const b = ev(node.r);
        if (node.op === '^') return guard(power(a, b, node), node);
        if (node.op === '*') {
          return guard({
            r: mul(a.r, b.r), dim: a.dim + b.dim, approx: a.approx || b.approx,
            fams: union(a.fams, b.fams), bare: a.bare && b.bare,
          }, node);
        }
        if (isZero(b.r)) throw new CalcError('Can’t divide by zero', node.r.s, node.r.e);
        return guard({
          r: div(a.r, b.r), dim: a.dim - b.dim, approx: a.approx || b.approx,
          fams: union(a.fams, b.fams), bare: a.bare && b.bare,
        }, node);
      }
    }
  };

  const v = ev(ast);
  return { value: { r: v.r, dim: v.dim, approx: v.approx, fams: v.fams }, assumptions, refs };
}

/** The first unit that appears in the source, for "answer in the unit I typed". */
export function firstTyped(ast: Node): (Node & { t: 'qty' }) | null {
  let best: (Node & { t: 'qty' }) | null = null;
  const walk = (n: Node) => {
    switch (n.t) {
      case 'qty':
        if (n.family && (!best || n.s < best.s)) best = n;
        return;
      case 'bin':
        walk(n.l);
        walk(n.r);
        return;
      case 'neg': case 'pct': case 'sqrt': case 'grp':
        walk(n.x);
        return;
      case 'ref':
        return;
    }
  };
  walk(ast);
  return best;
}
