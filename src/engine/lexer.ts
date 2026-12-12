// Turns what the user typed into tokens. Every token remembers where it came
// from (s..e) so the UI can show how the input was read and where errors are.

import { Rat, rat, parseDecimal } from './rational';
import { UnitId, Family, UNIT_WORDS, COMPOUND_WORDS, unitOf } from './units';

interface Base {
  /** Start offset in the source. */
  s: number;
  /** End offset (exclusive). */
  e: number;
  /** True when whitespace came before this token. */
  sp: boolean;
}

export interface NumTok extends Base {
  k: 'num';
  v: Rat;
  /** Written as a whole number (no decimal point, not a fraction glyph). */
  int: boolean;
  /** A single fraction glyph such as ½. */
  vulgar: boolean;
  text: string;
}
export interface UnitTok extends Base {
  k: 'unit';
  u: UnitId;
  /** Written as a tick mark (' or ") rather than a word. */
  tick: boolean;
}
export type Op = '+' | '-' | '*' | '/' | '^' | '(' | ')' | '%' | '=' | 'root';
export interface OpTok extends Base {
  k: 'op';
  o: Op;
  /**
   * "Soft" marks can be part of a length rather than an operator:
   * the plain hyphen in 4'-2" and the slash in 1/2.
   */
  soft: boolean;
}
export type Word = 'sqrt' | 'ans' | 'mem' | 'to' | 'pi';
export interface WordTok extends Base { k: 'word'; w: Word }
export interface RefTok extends Base { k: 'ref'; name: string }
export interface NoteTok extends Base { k: 'note'; text: string }
export interface BadTok extends Base { k: 'bad'; msg: string }
export interface EndTok extends Base { k: 'end' }

export type Tok = NumTok | UnitTok | OpTok | WordTok | RefTok | NoteTok | BadTok | EndTok;

const VULGAR: Record<string, [bigint, bigint]> = {
  '½': [1n, 2n], '⅓': [1n, 3n], '⅔': [2n, 3n], '¼': [1n, 4n], '¾': [3n, 4n],
  '⅕': [1n, 5n], '⅖': [2n, 5n], '⅗': [3n, 5n], '⅘': [4n, 5n], '⅙': [1n, 6n], '⅚': [5n, 6n],
  '⅛': [1n, 8n], '⅜': [3n, 8n], '⅝': [5n, 8n], '⅞': [7n, 8n],
};

const FOOT_TICKS = "'’‘′";
const INCH_TICKS = '"”“″';
const SPACE = /\s/;
const NUMBER = /(?:\d{1,3}(?:,\d{3})+(?![\d,])(?:\.\d+)?|\d+(?:\.\d*)?|\.\d+)/y;
const LETTERS = /[A-Za-z]+/y;
const REF_NAME = /[A-Za-z][A-Za-z0-9_]*/y;
// After a unit word, a bare 2 or 3 means squared / cubed (ft2, m3) unless it
// is clearly the start of an inches value (5ft2in, 5ft2 1/2).
const EXP_DIGIT = /[23](?![\d.,/'"’”″′])(?!\s*(?:in\b|inch|["”″]|\d+\/\d))/y;
const EXP_CARET = /\^[23](?![\d.])/y;

function matchAt(re: RegExp, src: string, i: number): string | null {
  re.lastIndex = i;
  const m = re.exec(src);
  return m ? m[0] : null;
}

export function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let sp = false;
  let seenTo = false;

  const push = (t: Tok) => {
    out.push(t);
    sp = false;
  };
  const prev = (): Tok | undefined => out[out.length - 1];
  const op = (o: Op, len: number, soft = false) => {
    push({ k: 'op', o, soft, s: i, e: i + len, sp });
    i += len;
  };
  const bad = (len: number, msg: string) => {
    push({ k: 'bad', msg, s: i, e: i + len, sp });
    i += len;
  };

  while (i < src.length) {
    const c = src[i];
    if (SPACE.test(c)) {
      sp = true;
      i += 1;
      continue;
    }

    if (c === '#') {
      push({ k: 'note', text: src.slice(i + 1).trim(), s: i, e: src.length, sp });
      i = src.length;
      break;
    }

    const num = matchAt(NUMBER, src, i);
    if (num !== null) {
      const v = parseDecimal(num.endsWith('.') ? num.slice(0, -1) : num);
      if (v === null) {
        bad(num.length, 'Can’t read this number');
        continue;
      }
      push({ k: 'num', v, int: !num.includes('.'), vulgar: false, text: num, s: i, e: i + num.length, sp });
      i += num.length;
      continue;
    }

    if (c in VULGAR) {
      const [n, d] = VULGAR[c];
      push({ k: 'num', v: rat(n, d), int: false, vulgar: true, text: c, s: i, e: i + 1, sp });
      i += 1;
      continue;
    }

    if (FOOT_TICKS.includes(c)) {
      // Two foot ticks in a row are an inch mark typed the long way.
      if (i + 1 < src.length && FOOT_TICKS.includes(src[i + 1])) {
        push({ k: 'unit', u: 'in', tick: true, s: i, e: i + 2, sp });
        i += 2;
      } else {
        push({ k: 'unit', u: 'ft', tick: true, s: i, e: i + 1, sp });
        i += 1;
      }
      continue;
    }
    if (INCH_TICKS.includes(c)) {
      push({ k: 'unit', u: 'in', tick: true, s: i, e: i + 1, sp });
      i += 1;
      continue;
    }

    const word = matchAt(LETTERS, src, i);
    if (word !== null) {
      const w = word.toLowerCase();
      const start = i;
      let end = i + word.length;

      const simple = (tok: Tok) => {
        push(tok);
        i = tok.e;
      };

      if (w === 'x') {
        simple({ k: 'op', o: '*', soft: false, s: start, e: end, sp });
        continue;
      }
      if (w === 'to' || w === 'as') {
        seenTo = true;
        simple({ k: 'word', w: 'to', s: start, e: end, sp });
        continue;
      }
      if (w === 'sqrt' || w === 'ans' || w === 'mem' || w === 'pi') {
        simple({ k: 'word', w, s: start, e: end, sp });
        continue;
      }

      // "sq ft", "cu. yd", "square metres", "cubic yards"
      if (w === 'sq' || w === 'square' || w === 'cu' || w === 'cubic') {
        const dim = w === 'sq' || w === 'square' ? 2 : 3;
        let j = end;
        if (src[j] === '.') j += 1;
        while (j < src.length && SPACE.test(src[j])) j += 1;
        const next = matchAt(LETTERS, src, j);
        const fam = next ? UNIT_WORDS[next.toLowerCase()] : undefined;
        const u = fam ? unitOf(fam, dim) : null;
        if (next && u) {
          end = j + next.length;
          if (src[end] === '.' && !/\d/.test(src[end + 1] ?? '')) end += 1;
          simple({ k: 'unit', u: u.id, tick: false, s: start, e: end, sp });
        } else {
          bad(word.length, '“' + word + '” needs a unit after it, like “' + w + ' ft”');
        }
        continue;
      }

      if (w in COMPOUND_WORDS) {
        simple({ k: 'unit', u: COMPOUND_WORDS[w], tick: false, s: start, e: end, sp });
        continue;
      }

      // "in" means inches after a number, and "convert to" anywhere else:
      // 5 ft 6 in   vs   5 m in ft
      if (w === 'in' && !seenTo) {
        const p = prev();
        if (!p || p.k !== 'num') {
          seenTo = true;
          simple({ k: 'word', w: 'to', s: start, e: end, sp });
          continue;
        }
      }

      let fam: Family | undefined = UNIT_WORDS[w];
      let trailingX = false;
      if (!fam && w.length > 1 && w.endsWith('x') && UNIT_WORDS[w.slice(0, -1)]) {
        // 12ftx10ft
        fam = UNIT_WORDS[w.slice(0, -1)];
        trailingX = true;
        end -= 1;
      }
      if (fam) {
        let dim = 1;
        if (!trailingX) {
          if (src[end] === '.' && !/\d/.test(src[end + 1] ?? '')) end += 1; // "ft."
          const sup = src[end];
          if (sup === '²' || sup === '³') {
            dim = sup === '²' ? 2 : 3;
            end += 1;
          } else {
            const caret = matchAt(EXP_CARET, src, end);
            const digit = caret ? null : matchAt(EXP_DIGIT, src, end);
            if (caret) {
              dim = caret[1] === '2' ? 2 : 3;
              end += 2;
            } else if (digit) {
              dim = digit === '2' ? 2 : 3;
              end += 1;
            }
          }
        }
        const u = unitOf(fam, dim);
        if (!u) {
          bad(end - start, 'Can’t read this unit');
          continue;
        }
        simple({ k: 'unit', u: u.id, tick: false, s: start, e: end, sp });
        if (trailingX) {
          push({ k: 'op', o: '*', soft: false, s: end, e: end + 1, sp: false });
          i = end + 1;
        }
        continue;
      }

      bad(word.length, 'Cubit doesn’t know “' + word + '”');
      continue;
    }

    if (c === '@') {
      const name = matchAt(REF_NAME, src, i + 1);
      if (name === null) {
        bad(1, 'Type a name after @, like @A');
        continue;
      }
      push({ k: 'ref', name, s: i, e: i + 1 + name.length, sp });
      i += 1 + name.length;
      continue;
    }

    if (c === '-' && src[i + 1] === '>') {
      seenTo = true;
      push({ k: 'word', w: 'to', s: i, e: i + 2, sp });
      i += 2;
      continue;
    }
    if (c === '→') {
      seenTo = true;
      push({ k: 'word', w: 'to', s: i, e: i + 1, sp });
      i += 1;
      continue;
    }
    if (c === 'π') {
      push({ k: 'word', w: 'pi', s: i, e: i + 1, sp });
      i += 1;
      continue;
    }
    if (c === '²' || c === '³') {
      // A raised 2 or 3 after anything that is not a unit word is a power.
      const s = i;
      push({ k: 'op', o: '^', soft: false, s, e: s + 1, sp });
      push({
        k: 'num', v: rat(c === '²' ? 2n : 3n), int: true, vulgar: false,
        text: c === '²' ? '2' : '3', s, e: s + 1, sp: false,
      });
      i += 1;
      continue;
    }

    switch (c) {
      case '+': op('+', 1); continue;
      case '-': case '–': case '—': case '‐': case '‑': op('-', 1, true); continue;
      case '−': op('-', 1); continue;
      case '*': case '×': case '·': case '∙': case '⋅': op('*', 1); continue;
      case '/': case '⁄': case '∕': op('/', 1, true); continue;
      case '÷': op('/', 1); continue;
      case '^': op('^', 1); continue;
      case '(': case '[': op('(', 1); continue;
      case ')': case ']': op(')', 1); continue;
      case '%': op('%', 1); continue;
      case '=': op('=', 1); continue;
      case '√': op('root', 1); continue;
      default:
        bad(1, 'Can’t read “' + c + '” here');
    }
  }

  out.push({ k: 'end', s: src.length, e: src.length, sp });
  return out;
}
