// Recursive-descent parser. The interesting part is parseQuantity, which
// assembles one length out of pieces such as  5' - 6 1/2"  and decides
// whether a hyphen or a slash belongs to the length or is an operator.

import { Rat, rat, add, mul } from './rational';
import { Tok, NumTok, UnitTok, OpTok, Op, lex } from './lexer';
import { UnitId, Family, unit } from './units';

export class CalcError extends Error {
  /** Units that would settle the problem if added to the marked number. */
  fixes: UnitId[] = [];
  constructor(
    message: string,
    public s: number,
    public e: number,
    /** The input simply stops too early (the user is probably still typing). */
    public incomplete = false,
  ) {
    super(message);
  }
}

/** One number-with-unit piece of a length, kept for the read-back. */
export interface QtyPiece {
  /** The whole/decimal part as typed, or '' when there is only a fraction. */
  whole: string;
  frac: [bigint, bigint] | null;
  unit: UnitId | null;
  /** The unit was not typed: a bare number after feet is read as inches. */
  implied: boolean;
}

/** How a length was typed, used for "answer in the unit I typed". */
export type TypedStyle = 'ftin' | 'ft' | 'infrac' | 'in' | 'unit';

export type Node =
  | {
      t: 'qty'; s: number; e: number;
      pieces: QtyPiece[];
      /** Value in metres^dim. */
      value: Rat;
      dim: number;
      family: Family | null;
      /** Every unit family written in the literal (ft and in for 5'6"). */
      fams: Family[];
      style: TypedStyle;
    }
  | { t: 'bin'; s: number; e: number; op: '+' | '-' | '*' | '/' | '^'; l: Node; r: Node; implicit: boolean; os: number; oe: number }
  | { t: 'neg'; s: number; e: number; x: Node }
  | { t: 'pct'; s: number; e: number; x: Node }
  | { t: 'sqrt'; s: number; e: number; x: Node; glyph: boolean }
  | { t: 'grp'; s: number; e: number; x: Node }
  | { t: 'ref'; s: number; e: number; kind: 'var' | 'ans' | 'mem' | 'pi'; name: string };

/** Where "to ..." sends the answer. */
export type Target =
  | { kind: 'ftin' }
  | { kind: 'infrac' }
  | { kind: 'unit'; unit: UnitId };

export interface Parsed {
  tokens: Tok[];
  /** Spans of each value literal, collected even if parsing fails later. */
  qtys: { s: number; e: number; hasUnit: boolean }[];
  ast: Node | null;
  assign: string | null;
  target: Target | null;
  /** Span of the "to unit" part, when there is one. */
  ts: number;
  te: number;
  note: string;
  error: CalcError | null;
  empty: boolean;
}

function isOp<O extends Op>(t: Tok, o: O): t is OpTok & { o: O } {
  return t.k === 'op' && t.o === o;
}
const isNum = (t: Tok): t is NumTok => t.k === 'num';
const isPlainInt = (t: Tok): t is NumTok => t.k === 'num' && t.int;
const isUnit = (t: Tok): t is UnitTok => t.k === 'unit';

interface NumRead {
  value: Rat;
  whole: string;
  frac: [bigint, bigint] | null;
  /** A decimal point was typed. */
  decimal: boolean;
  /** Number of tokens used. */
  len: number;
}

export interface ParseOptions {
  /**
   * Read a dash with spaces around it as part of one length when inches
   * follow: 12' - 6" is 12 ft 6 in (the way Revit writes dimensions)
   * instead of a subtraction.
   */
  spacedDash?: boolean;
}

class Parser {
  pos = 0;
  qtys: Parsed['qtys'] = [];
  constructor(public toks: Tok[], public src: string, public opts: ParseOptions = {}) {}

  peek(): Tok {
    return this.toks[this.pos];
  }
  at(offset: number): Tok {
    const i = this.pos + offset;
    return this.toks[i < this.toks.length ? i : this.toks.length - 1];
  }
  text(t: Tok): string {
    return this.src.slice(t.s, t.e);
  }

  // expr := term (('+' | '-') term)*
  parseExpr(): Node {
    let left = this.parseTerm();
    for (;;) {
      const t = this.peek();
      if (isOp(t, '+') || isOp(t, '-')) {
        this.pos += 1;
        const right = this.parseTerm();
        left = { t: 'bin', op: t.o as '+' | '-', l: left, r: right, implicit: false, s: left.s, e: right.e, os: t.s, oe: t.e };
      } else return left;
    }
  }

  // term := unary (('*' | '/') unary | implicit-multiplication)*
  parseTerm(): Node {
    let left = this.parseUnary();
    for (;;) {
      const t = this.peek();
      if (isOp(t, '*') || isOp(t, '/')) {
        this.pos += 1;
        const right = this.parseUnary();
        left = { t: 'bin', op: t.o as '*' | '/', l: left, r: right, implicit: false, s: left.s, e: right.e, os: t.s, oe: t.e };
      } else if (isOp(t, '(') || isOp(t, 'root') || t.k === 'ref' || (t.k === 'word' && t.w !== 'to')) {
        // 2(3 + 4), 2 sqrt(9), 2π
        const right = this.parseUnary();
        left = { t: 'bin', op: '*', l: left, r: right, implicit: true, s: left.s, e: right.e, os: t.s, oe: t.s };
      } else return left;
    }
  }

  // unary := ('-' | '+') unary | power
  parseUnary(): Node {
    const t = this.peek();
    if (isOp(t, '-')) {
      this.pos += 1;
      const x = this.parseUnary();
      return { t: 'neg', x, s: t.s, e: x.e };
    }
    if (isOp(t, '+')) {
      this.pos += 1;
      return this.parseUnary();
    }
    return this.parsePower();
  }

  // power := postfix ('^' unary)?
  parsePower(): Node {
    const base = this.parsePostfix();
    const t = this.peek();
    if (isOp(t, '^')) {
      this.pos += 1;
      const exp = this.parseUnary();
      return { t: 'bin', op: '^', l: base, r: exp, implicit: false, s: base.s, e: exp.e, os: t.s, oe: t.e };
    }
    return base;
  }

  // postfix := primary '%'*
  parsePostfix(): Node {
    let x = this.parsePrimary();
    while (isOp(this.peek(), '%')) {
      x = { t: 'pct', x, s: x.s, e: this.peek().e };
      this.pos += 1;
    }
    return x;
  }

  parsePrimary(): Node {
    const t = this.peek();
    if (isNum(t)) return this.parseQuantity();

    if (isOp(t, '(')) {
      this.pos += 1;
      const x = this.parseExpr();
      const close = this.peek();
      if (!isOp(close, ')')) {
        if (close.k === 'end') throw new CalcError('Close the bracket', t.s, t.e, true);
        throw this.unexpected(close);
      }
      this.pos += 1;
      return { t: 'grp', x, s: t.s, e: close.e };
    }

    if (isOp(t, 'root') || (t.k === 'word' && t.w === 'sqrt')) {
      this.pos += 1;
      const next = this.peek();
      if (next.k === 'end') throw new CalcError('Square root of what?', t.s, t.e, true);
      if (t.k === 'word' && !isOp(next, '(')) {
        throw new CalcError('Put brackets after sqrt, like sqrt(9)', t.s, t.e);
      }
      const x = this.parsePrimary();
      return { t: 'sqrt', x, s: t.s, e: x.e, glyph: t.k === 'op' };
    }

    if (t.k === 'word' && t.w !== 'to') {
      this.pos += 1;
      return { t: 'ref', kind: t.w as 'ans' | 'mem' | 'pi', name: t.w, s: t.s, e: t.e };
    }
    if (t.k === 'ref') {
      this.pos += 1;
      return { t: 'ref', kind: 'var', name: t.name, s: t.s, e: t.e };
    }

    if (t.k === 'end') {
      const before = this.pos > 0 ? this.toks[this.pos - 1] : null;
      if (before) {
        throw new CalcError('Something is missing after “' + this.text(before) + '”', before.s, before.e, true);
      }
      throw new CalcError('Nothing to work out yet', 0, 0, true);
    }
    if (isUnit(t)) throw new CalcError('A number is missing before this unit', t.s, t.e);
    throw this.unexpected(t);
  }

  unexpected(t: Tok): CalcError {
    if (isOp(t, ')')) return new CalcError('This bracket was never opened', t.s, t.e);
    if (t.k === 'num' || t.k === 'unit') {
      return new CalcError('Something is missing before this — add +, −, × or ÷', t.s, t.e);
    }
    if (t.k === 'word' && t.w === 'to') {
      return new CalcError('“' + this.text(t) + '” needs a value before it', t.s, t.e);
    }
    if (isOp(t, '=')) return new CalcError('Use = only to save a value, like @A = 5\' + 3"', t.s, t.e);
    if (t.k === 'end') return new CalcError('Something is missing at the end', t.s, t.e, true);
    return new CalcError('Didn’t expect “' + this.text(t) + '” here', t.s, t.e);
  }

  /**
   * Read one number starting at the current token. Handles mixed numbers
   * (6 1/2, 6-1/2, 6½) and fractions that carry a unit (1/2").
   * `inchCtx` is true directly after a feet value, where a bare number or
   * fraction is read as inches.
   */
  readNumber(inchCtx: boolean): NumRead {
    const t0 = this.peek() as NumTok;
    const plain = (len: number, value: Rat, whole: string, frac: [bigint, bigint] | null): NumRead => ({
      value, whole, frac, decimal: !t0.int && !t0.vulgar, len,
    });

    if (t0.vulgar) return plain(1, t0.v, '', [t0.v.n, t0.v.d]);
    if (!t0.int) return plain(1, t0.v, t0.text, null);

    const t1 = this.at(1);
    const t2 = this.at(2);
    const t3 = this.at(3);
    const t4 = this.at(4);

    // 6½ or 6 ½
    if (isNum(t1) && t1.vulgar) {
      return plain(2, add(t0.v, t1.v), t0.text, [t1.v.n, t1.v.d]);
    }

    const fracAt = (a: Tok, slash: Tok, b: Tok): [bigint, bigint] | null => {
      if (!isPlainInt(a) || !isPlainInt(b)) return null;
      if (!(isOp(slash, '/') && slash.soft) || slash.sp || b.sp) return null;
      return [a.v.n, b.v.n];
    };
    const checkDen = (f: [bigint, bigint], at: Tok) => {
      if (f[1] === 0n) throw new CalcError('A fraction can’t have zero underneath', at.s, at.e);
    };

    // 6 1/2  (a space, then a proper fraction)
    if (t1.sp) {
      const f = fracAt(t1, t2, t3);
      if (f && f[0] < f[1]) {
        return plain(4, add(t0.v, rat(f[0], f[1])), t0.text, f);
      }
    }

    // 6-1/2"  (hyphen-joined, as written on drawings and typed into CAD).
    // Only read this way when it is clearly a length: a unit follows, or we
    // are in the inches position after feet. Plain "6-1/2" stays arithmetic.
    if (isOp(t1, '-') && t1.soft && !t1.sp && !t2.sp) {
      const f = fracAt(t2, t3, t4);
      if (f && f[1] !== 0n && f[0] < f[1] && (inchCtx || isUnit(this.at(5)))) {
        return plain(5, add(t0.v, rat(f[0], f[1])), t0.text, f);
      }
    }

    // 1/2"  (a fraction that carries a unit), or 5' 1/2 in the inches position
    {
      const f = fracAt(t0, t1, t2);
      if (f) {
        const unitFollows = isUnit(t3);
        if (unitFollows || (inchCtx && f[0] < f[1])) {
          checkDen(f, t2);
          return plain(3, rat(f[0], f[1]), '', f);
        }
      }
    }

    return plain(1, t0.v, t0.text, null);
  }

  /** After whole inches, a following fraction still belongs to them: 2" 5/8 */
  readFractionTail(): [bigint, bigint] | null {
    const a = this.peek();
    if (isNum(a) && a.vulgar) {
      this.pos += 1;
      return [a.v.n, a.v.d];
    }
    const slash = this.at(1);
    const b = this.at(2);
    if (isPlainInt(a) && isOp(slash, '/') && slash.soft && !slash.sp && isPlainInt(b) && !b.sp) {
      if (b.v.n !== 0n && a.v.n < b.v.n) {
        this.pos += 3;
        return [a.v.n, b.v.n];
      }
    }
    return null;
  }

  parseQuantity(): Node {
    const first = this.peek();
    const n1 = this.readNumber(false);
    this.pos += n1.len;
    let end = this.toks[this.pos - 1].e;
    const pieces: QtyPiece[] = [];

    const u1 = this.peek();
    if (!isUnit(u1)) {
      // A bare number.
      pieces.push({ whole: n1.whole, frac: n1.frac, unit: null, implied: false });
      this.qtys.push({ s: first.s, e: end, hasUnit: false });
      return { t: 'qty', pieces, value: n1.value, dim: 0, family: null, fams: [], style: 'unit', s: first.s, e: end };
    }
    this.pos += 1;
    end = u1.e;
    const def1 = unit(u1.u);
    let value = mul(n1.value, def1.factor);
    let style: TypedStyle = 'unit';
    const piece1: QtyPiece = { whole: n1.whole, frac: n1.frac, unit: u1.u, implied: false };
    pieces.push(piece1);

    const inchFactor = unit('in').factor;

    if (u1.u === 'ft') {
      style = n1.decimal ? 'ft' : 'ftin';
      // Is an inches part attached?  5'6"  5' 6"  5'-6"  5'6  5' 6 1/2
      const save = this.pos;
      let joined = false;
      const h = this.peek();
      // A spaced dash only joins when asked to, and only when inches follow.
      let mustBeInches = false;
      if (isOp(h, '-') && h.soft && isNum(this.at(1))) {
        if (!h.sp && !this.at(1).sp) {
          joined = true;
          this.pos += 1;
        } else if (this.opts.spacedDash) {
          joined = true;
          mustBeInches = true;
          this.pos += 1;
        }
      }
      if (isNum(this.peek())) {
        const n2 = this.readNumber(true);
        const after = this.at(n2.len);
        const inchMark = isUnit(after) && after.u === 'in';
        if (inchMark || (!isUnit(after) && !mustBeInches)) {
          this.pos += n2.len;
          end = this.toks[this.pos - 1].e;
          const piece2: QtyPiece = { whole: n2.whole, frac: n2.frac, unit: 'in', implied: !inchMark };
          let inches = n2.value;
          if (inchMark) {
            this.pos += 1;
            end = after.e;
          }
          if (!piece2.frac && !n2.decimal) {
            const tail = this.readFractionTail();
            if (tail) {
              piece2.frac = tail;
              inches = add(inches, rat(tail[0], tail[1]));
              end = this.toks[this.pos - 1].e;
              const again = this.peek();
              if (isUnit(again) && again.u === 'in') {
                this.pos += 1;
                end = again.e;
                piece2.implied = false;
              }
            }
          }
          pieces.push(piece2);
          value = add(value, mul(inches, inchFactor));
          style = 'ftin';
        } else {
          // 4'-2' or 5' 3mm: the next number is its own value.
          this.pos = save;
        }
      } else if (joined) {
        this.pos = save;
      }
    } else if (u1.u === 'in') {
      style = n1.decimal ? 'in' : 'infrac';
      if (!n1.frac && !n1.decimal) {
        const tail = this.readFractionTail();
        if (tail) {
          piece1.frac = tail;
          value = add(value, mul(rat(tail[0], tail[1]), inchFactor));
          end = this.toks[this.pos - 1].e;
          const again = this.peek();
          if (isUnit(again) && again.u === 'in') {
            this.pos += 1;
            end = again.e;
          }
        }
      }
    }

    this.qtys.push({ s: first.s, e: end, hasUnit: true });
    const fams: Family[] = pieces.length > 1 ? [def1.family, 'in'] : [def1.family];
    return { t: 'qty', pieces, value, dim: def1.dim, family: def1.family, fams, style, s: first.s, e: end };
  }

  parseTarget(): Target {
    const kw = this.toks[this.pos - 1];
    const t = this.peek();
    if (!isUnit(t)) {
      if (t.k === 'end') throw new CalcError('Convert to which unit? For example “to mm”', kw.s, kw.e, true);
      throw new CalcError('Convert to which unit? For example “to mm”', t.s, t.e);
    }
    this.pos += 1;
    if (t.u === 'ft') {
      // "to ft in", "to ft-in", "to '"" — feet and inches as on a tape
      let look = this.peek();
      let skip = 0;
      if (isOp(look, '-')) {
        look = this.at(1);
        skip = 1;
      }
      if (isUnit(look) && look.u === 'in') {
        this.pos += skip + 1;
        return { kind: 'ftin' };
      }
      if (t.tick) return { kind: 'ftin' };
    }
    if (t.u === 'in' && t.tick) return { kind: 'infrac' };
    return { kind: 'unit', unit: t.u };
  }
}

export function parse(src: string, opts: ParseOptions = {}): Parsed {
  const tokens = lex(src);
  const out: Parsed = { tokens, qtys: [], ast: null, assign: null, target: null, ts: 0, te: 0, note: '', error: null, empty: false };

  let work = tokens;
  const noteTok = work.find((t) => t.k === 'note');
  if (noteTok && noteTok.k === 'note') {
    out.note = noteTok.text;
    work = work.filter((t) => t.k !== 'note');
  }
  const endTok = work[work.length - 1];

  // "@name = ..." saves the answer under that name.
  let start = 0;
  if (work.length >= 2 && work[0].k === 'ref' && isOp(work[1], '=')) {
    out.assign = work[0].name;
    start = 2;
  }
  // "5 + 3 =" — a trailing equals sign is harmless.
  if (work.length - start >= 3 && isOp(work[work.length - 2], '=')) {
    work = [...work.slice(0, -2), endTok];
  }
  if (work.length - start === 1) {
    out.empty = true;
    if (out.assign) {
      out.error = new CalcError('Type the value to save as @' + out.assign, work[1].s, work[1].e, true);
    }
    return out;
  }

  const p = new Parser(work, src, opts);
  p.pos = start;
  try {
    const firstBad = work.find((t) => t.k === 'bad');
    const ast = p.parseExpr();
    const kw = p.peek();
    if (kw.k === 'word' && kw.w === 'to') {
      out.ts = p.peek().s;
      p.pos += 1;
      out.target = p.parseTarget();
      out.te = p.toks[p.pos - 1].e;
    }
    if (p.peek().k !== 'end') throw p.unexpected(p.peek());
    if (firstBad && firstBad.k === 'bad') throw new CalcError(firstBad.msg, firstBad.s, firstBad.e);
    out.ast = ast;
  } catch (err) {
    if (!(err instanceof CalcError)) throw err;
    // A character we could not read at all is the most useful thing to report.
    const firstBad = work.find((t) => t.k === 'bad');
    out.error = firstBad && firstBad.k === 'bad' ? new CalcError(firstBad.msg, firstBad.s, firstBad.e) : err;
  }
  out.qtys = p.qtys;
  return out;
}
