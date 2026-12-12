// The "read-back": the expression as Cubit understood it, in tidy notation,
// so a user can check it against what they meant.

import { Node, Target } from './parser';
import { Assumption } from './evaluate';
import { UnitId, unit } from './units';

export type RPart =
  | { t: 'num'; v: string }
  | { t: 'frac'; n: string; d: string }
  /** ghost: the unit was assumed, not typed. */
  | { t: 'unit'; v: string; tick: boolean; ghost: boolean }
  | { t: 'op'; v: string }
  | { t: 'sup'; v: string }
  | { t: 'fn'; v: string }
  | { t: 'name'; v: string }
  | { t: 'paren'; v: string }
  | { t: 'gap' };

function unitPart(id: UnitId, ghost: boolean): RPart {
  if (id === 'ft') return { t: 'unit', v: '′', tick: true, ghost };
  if (id === 'in') return { t: 'unit', v: '″', tick: true, ghost };
  return { t: 'unit', v: unit(id).symbol, tick: false, ghost };
}

function tidyNumber(text: string): string {
  let t = text;
  if (t.endsWith('.')) t = t.slice(0, -1);
  if (t.startsWith('.')) t = '0' + t;
  return t;
}

export function targetLabel(target: Target): string {
  if (target.kind === 'ftin') return 'ft-in';
  if (target.kind === 'infrac') return 'in (fractions)';
  return unit(target.unit).symbol;
}

export function readBack(ast: Node, assumptions: Assumption[], assign: string | null, target: Target | null): RPart[] {
  const out: RPart[] = [];
  const assumed = new Map<string, UnitId>();
  for (const a of assumptions) assumed.set(a.s + ':' + a.e, a.unit);

  const emit = (n: Node): void => {
    const ghost = assumed.get(n.s + ':' + n.e);
    if (ghost && n.t !== 'qty') {
      const wrap = n.t !== 'grp';
      if (wrap) out.push({ t: 'paren', v: '(' });
      body(n);
      if (wrap) out.push({ t: 'paren', v: ')' });
      out.push(unitPart(ghost, true));
      return;
    }
    body(n);
    if (ghost) out.push(unitPart(ghost, true));
  };

  const body = (n: Node): void => {
    switch (n.t) {
      case 'qty':
        n.pieces.forEach((p, i) => {
          if (i > 0) out.push({ t: 'gap' });
          if (p.whole !== '') out.push({ t: 'num', v: tidyNumber(p.whole) });
          if (p.frac) out.push({ t: 'frac', n: p.frac[0].toString(), d: p.frac[1].toString() });
          if (p.unit) out.push(unitPart(p.unit, false));
        });
        return;
      case 'grp':
        out.push({ t: 'paren', v: '(' });
        emit(n.x);
        out.push({ t: 'paren', v: ')' });
        return;
      case 'neg':
        out.push({ t: 'op', v: '−' });
        emit(n.x);
        return;
      case 'pct':
        emit(n.x);
        out.push({ t: 'unit', v: '%', tick: true, ghost: false });
        return;
      case 'sqrt':
        out.push({ t: 'fn', v: '√' });
        emit(n.x);
        return;
      case 'ref':
        out.push({ t: 'name', v: n.kind === 'var' ? '@' + n.name : n.kind === 'pi' ? 'π' : n.name });
        return;
      case 'bin': {
        // (5 m)² must not look like 5 m²: bracket a base that carries a unit,
        // unless it is a single tick-mark length such as 9′.
        const l = n.l;
        const wrap = n.op === '^' && l.t === 'qty' && l.family !== null && !(l.pieces.length === 1 && l.family === 'ft' && l.dim === 1) && !(l.pieces.length === 1 && l.family === 'in' && l.dim === 1);
        if (wrap) out.push({ t: 'paren', v: '(' });
        emit(n.l);
        if (wrap) out.push({ t: 'paren', v: ')' });
        if (n.op === '^') {
          const r = n.r;
          if (r.t === 'qty' && r.dim === 0 && r.pieces.length === 1 && !r.pieces[0].frac) {
            out.push({ t: 'sup', v: tidyNumber(r.pieces[0].whole) });
            return;
          }
          out.push({ t: 'op', v: '^' });
          emit(n.r);
          return;
        }
        const sym = n.op === '+' ? '+' : n.op === '-' ? '−' : n.op === '*' ? '×' : '÷';
        out.push({ t: 'op', v: ' ' + sym + ' ' });
        emit(n.r);
        return;
      }
    }
  };

  if (assign) out.push({ t: 'name', v: '@' + assign }, { t: 'op', v: ' = ' });
  emit(ast);
  if (target) out.push({ t: 'op', v: ' → ' }, { t: 'unit', v: targetLabel(target), tick: true, ghost: false });
  return out;
}

/** Plain-text version of a read-back, for exports and labels. */
export function readText(parts: RPart[]): string {
  return parts
    .map((p) => {
      switch (p.t) {
        case 'num': case 'op': case 'fn': case 'name': case 'paren': return p.v;
        case 'frac': return ' ' + p.n + '/' + p.d;
        case 'unit': return (p.tick ? '' : ' ') + p.v;
        case 'sup': return '^' + p.v;
        case 'gap': return ' ';
      }
    })
    .join('')
    .replace(/\(\s+/g, '(')
    .replace(/^\s+/, '')
    .replace(/([ (−])\s+(\d+\/)/g, '$1$2');
}
