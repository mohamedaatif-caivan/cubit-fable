// The purpose-built keypad. Feet, inches, metric and every sixteenth are one
// tap away; the phone's own keyboard never has to open.

import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { ans, input, settings } from '../state';
import { buzz, commit, editor, memoryAdd, memoryClear, openOverlay } from '../actions';
import { Frac, Icon } from './parts';

type Kind = 'num' | 'unit' | 'op' | 'fn' | 'util' | 'eq' | 'frac' | 'frac16' | 'danger';

interface Key {
  id: string;
  label: ComponentChildren;
  /** Spoken name. */
  say: string;
  kind: Kind;
  run: () => void;
  /** Holding the key repeats it. */
  repeat?: boolean;
  /** Stay on the functions page after this key. */
  stay?: boolean;
}

const api = () => editor.api!;

function insert(text: string) {
  api().insert(text);
}

/** Insert a word (ans, mem, a unit) with a space if it would run into a letter. */
function insertWord(text: string) {
  const before = api().before();
  insert((/[A-Za-z0-9_²³]$/.test(before) && /^[A-Za-z@^]/.test(text) && !/\d$/.test(before) ? ' ' : '') + text);
}

function insertUnit(text: string) {
  insert(text);
}

function insertPower(text: string) {
  // After a unit word, "m^2" would mean square metres; a space keeps it a power.
  const before = api().before();
  insert((/[A-Za-z]$/.test(before) ? ' ' : '') + text);
}

function operator(sym: string) {
  const before = api().before();
  if (before.trim() === '' && input.value.trim() === '' && ans.value) {
    insert('ans ' + sym + ' ');
    return;
  }
  // Pressing a second operator replaces the first.
  const m = / [+−×÷] $/.exec(before);
  if (m && sym !== '−') {
    api().replaceBefore(3, ' ' + sym + ' ');
    return;
  }
  insert((before.endsWith(' ') || before === '' || before.endsWith('(') ? '' : ' ') + sym + ' ');
}

function bracket() {
  const before = api().before();
  let open = 0;
  for (const ch of before) {
    if (ch === '(') open += 1;
    else if (ch === ')') open -= 1;
  }
  const afterValue = /[0-9'"’”)a-zA-Z²³%.]\s*$/.test(before);
  insert(open > 0 && afterValue ? ')' : '(');
}

/** A fraction key: adds the fraction to the number before it, or corrects the one just entered. */
function fraction(n: number, d: number) {
  const before = api().before();
  const text = n + '/' + d;
  const prev = /(^|[\s"'’”(])(\d+\/\d+)$/.exec(before);
  if (prev) {
    api().replaceBefore(prev[2].length, text);
    return;
  }
  insert((/[\d"”]$/.test(before) ? ' ' : '') + text);
}

function percent() {
  const before = api().before();
  if (before.trim() === '' && ans.value) insert('ans + ');
  else insert('%');
}

const frac = (n: number, d: number, kind: Kind): Key => ({
  id: `f${n}_${d}`, label: <Frac n={String(n)} d={String(d)} />, say: `${n} over ${d}`, kind, run: () => fraction(n, d),
});
const digit = (dch: string): Key => ({ id: 'd' + dch, label: dch, say: dch, kind: 'num', run: () => insert(dch) });

const K: Record<string, Key> = {
  ft: { id: 'ft', label: <><b>′</b><small>ft</small></>, say: 'feet', kind: 'unit', run: () => insertUnit("'") },
  in: { id: 'in', label: <><b>″</b><small>in</small></>, say: 'inches', kind: 'unit', run: () => insertUnit('"') },
  mm: { id: 'mm', label: 'mm', say: 'millimetres', kind: 'unit', run: () => insertUnit('mm') },
  cm: { id: 'cm', label: 'cm', say: 'centimetres', kind: 'unit', run: () => insertUnit('cm') },
  m: { id: 'm', label: 'm', say: 'metres', kind: 'unit', run: () => insertUnit('m') },
  yd: { id: 'yd', label: 'yd', say: 'yards', kind: 'unit', run: () => insertUnit('yd') },
  ft2: { id: 'ft2', label: 'ft²', say: 'square feet', kind: 'unit', run: () => insertUnit('ft²') },
  ft3: { id: 'ft3', label: 'ft³', say: 'cubic feet', kind: 'unit', run: () => insertUnit('ft³') },
  yd3: { id: 'yd3', label: 'yd³', say: 'cubic yards', kind: 'unit', run: () => insertUnit('yd³') },
  m2: { id: 'm2', label: 'm²', say: 'square metres', kind: 'unit', run: () => insertUnit('m²') },
  m3: { id: 'm3', label: 'm³', say: 'cubic metres', kind: 'unit', run: () => insertUnit('m³') },
  pct: { id: 'pct', label: '%', say: 'percent', kind: 'op', run: percent },
  div: { id: 'div', label: '÷', say: 'divide', kind: 'op', run: () => operator('÷') },
  mul: { id: 'mul', label: '×', say: 'times', kind: 'op', run: () => operator('×') },
  sub: { id: 'sub', label: '−', say: 'minus', kind: 'op', run: () => operator('−') },
  add: { id: 'add', label: '+', say: 'plus', kind: 'op', run: () => operator('+') },
  eq: { id: 'eq', label: '=', say: 'equals', kind: 'eq', run: () => { commit(); } },
  bs: { id: 'bs', label: <Icon name="back" size={26} />, say: 'delete', kind: 'util', run: () => api().backspace(), repeat: true, stay: true },
  clr: { id: 'clr', label: 'C', say: 'clear', kind: 'danger', run: () => api().set(''), stay: true },
  par: { id: 'par', label: '( )', say: 'bracket', kind: 'util', run: bracket },
  dot: { id: 'dot', label: '.', say: 'point', kind: 'num', run: () => insert('.') },
  slash: { id: 'slash', label: <span class="xy">x/y</span>, say: 'fraction bar', kind: 'fn', run: () => insert('/') },
  sq: { id: 'sq', label: <>x<sup>2</sup></>, say: 'squared', kind: 'fn', run: () => insertPower('^2') },
  root: { id: 'root', label: '√', say: 'square root', kind: 'fn', run: () => insertWord('√(') },
  pow: { id: 'pow', label: <>x<sup>y</sup></>, say: 'to the power', kind: 'fn', run: () => insertPower('^') },
  pi: { id: 'pi', label: 'π', say: 'pi', kind: 'fn', run: () => insertWord('π') },
  to: { id: 'to', label: <>to<small>unit</small></>, say: 'convert to a unit', kind: 'fn', run: () => openOverlay({ kind: 'convert' }) },
  ans: { id: 'ans', label: 'ans', say: 'last answer', kind: 'fn', run: () => insertWord('ans') },
  mem: { id: 'mem', label: 'mem', say: 'recall memory', kind: 'fn', run: () => insertWord('mem') },
  mplus: { id: 'mplus', label: 'M+', say: 'add to memory', kind: 'fn', run: () => memoryAdd(1), stay: true },
  mminus: { id: 'mminus', label: 'M−', say: 'subtract from memory', kind: 'fn', run: () => memoryAdd(-1), stay: true },
  mc: { id: 'mc', label: 'MC', say: 'clear memory', kind: 'fn', run: memoryClear, stay: true },
  at: { id: 'at', label: <>@<small>saved</small></>, say: 'saved values', kind: 'fn', run: () => openOverlay({ kind: 'values' }) },
  left: { id: 'left', label: <Icon name="left" />, say: 'move left', kind: 'util', run: () => api().move(-1), repeat: true, stay: true },
  right: { id: 'right', label: <Icon name="right" />, say: 'move right', kind: 'util', run: () => api().move(1), repeat: true, stay: true },
};
for (const dch of '0123456789') K['d' + dch] = digit(dch);

const EIGHTHS: Key[] = [frac(1, 8, 'frac'), frac(1, 4, 'frac'), frac(3, 8, 'frac'), frac(1, 2, 'frac'), frac(5, 8, 'frac'), frac(3, 4, 'frac'), frac(7, 8, 'frac')];
const SIXTEENTHS: Key[] = [1, 3, 5, 7, 9, 11, 13, 15].map((n) => frac(n, 16, 'frac16'));

const keys = (ids: string): (Key | 'fn')[] => ids.split(/\s+/).filter(Boolean).map((id) => (id === 'FN' ? 'fn' : K[id]));

const MAIN_PORTRAIT = keys(`
  ft in mm m pct
  d7 d8 d9 div bs
  d4 d5 d6 mul clr
  d1 d2 d3 sub par
  FN d0 dot add eq`);
const FN_PORTRAIT = keys(`
  yd ft2 ft3 yd3 bs
  cm m2 m3 to clr
  sq root pow slash pi
  ans mem mplus mminus mc
  FN left right at eq`);
const MAIN_LANDSCAPE = keys(`
  d7 d8 d9 ft div bs
  d4 d5 d6 in mul clr
  d1 d2 d3 mm sub par
  FN d0 dot m add eq`);
const FN_LANDSCAPE = keys(`
  yd ft2 ft3 yd3 pct bs
  cm m2 m3 to pi clr
  sq root pow slash left right
  FN ans mem at mplus eq`);

function KeyButton({ k, onDone }: { k: Key; onDone: (k: Key) => void }) {
  const timer = useRef<{ delay: number; every: number; fired: boolean }>({ delay: 0, every: 0, fired: false });
  const stop = () => {
    clearTimeout(timer.current.delay);
    clearInterval(timer.current.every);
  };
  const press = () => {
    buzz(6);
    k.run();
    onDone(k);
  };
  return (
    <button
      type="button"
      class={'key k-' + k.kind}
      data-key={k.id}
      aria-label={k.say}
      tabIndex={-1}
      onPointerDown={(e) => {
        // Keep the caret in the input instead of moving focus to the key.
        if (e.pointerType === 'mouse') e.preventDefault();
        if (!k.repeat) return;
        timer.current.fired = false;
        stop();
        timer.current.delay = window.setTimeout(() => {
          timer.current.every = window.setInterval(() => {
            timer.current.fired = true;
            k.run();
          }, 70);
        }, 420);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        stop();
        if (timer.current.fired) {
          timer.current.fired = false;
          return;
        }
        press();
      }}
    >
      {k.label}
    </button>
  );
}

export function Keypad({ landscape }: { landscape: boolean }) {
  const [fn, setFn] = useState(false);
  const [six, setSix] = useState(false);
  const s = settings.value;
  const main = landscape ? (fn ? FN_LANDSCAPE : MAIN_LANDSCAPE) : fn ? FN_PORTRAIT : MAIN_PORTRAIT;
  const done = (k: Key) => {
    if (fn && !k.stay) setFn(false);
  };
  const fnKey = (
    <button type="button" class={'key k-util k-toggle' + (fn ? ' on' : '')} aria-label={fn ? 'Number keys' : 'More keys'}
      aria-pressed={fn} tabIndex={-1} key="fn"
      onPointerDown={(e) => { if (e.pointerType === 'mouse') e.preventDefault(); }}
      onClick={() => { buzz(6); setFn(!fn); }}>
      {fn ? '123' : <span class="fx">ƒ<small>more</small></span>}
    </button>
  );
  // One row of eighths. The "16ths" key swaps it for sixteenths for one entry.
  // (Settings can show both rows all the time, or none.)
  const mode = s.fractionKeys;
  const both = mode === 'both';
  const doneFrac = (k: Key) => {
    setSix(false);
    done(k);
  };
  const swap = (
    <button type="button" class={'key k-util k-swap' + (six ? ' on' : '')} aria-label={six ? 'Eighths' : 'Sixteenths'} tabIndex={-1} key="swap"
      onPointerDown={(e) => { if (e.pointerType === 'mouse') e.preventDefault(); }}
      onClick={() => { buzz(6); setSix(!six); }}>
      <Frac n="x" d={six ? '8' : '16'} />
    </button>
  );
  const fracKeys = (list: Key[]) => list.map((k) => <KeyButton key={k.id} k={k} onDone={doneFrac} />);
  const slash = <KeyButton k={K.slash} onDone={done} />;

  return (
    <div class={'pad' + (landscape ? ' pad-land' : '') + (mode === 'none' ? ' no-frac' : both ? ' frac-both' : '')} role="group" aria-label="Keypad">
      {mode === 'eighths' && (
        <div class="fracs">
          <div class="fr" style={{ '--n': landscape ? 3 : six ? 9 : 8 }}>
            {fracKeys(six ? SIXTEENTHS : EIGHTHS)}
            {landscape && !six && slash}
            {swap}
          </div>
        </div>
      )}
      {both && (
        <div class="fracs">
          <div class="fr" style={{ '--n': landscape ? 4 : 8 }}>
            {fracKeys(EIGHTHS)}
            {slash}
            {landscape && fracKeys(SIXTEENTHS)}
          </div>
          {!landscape && <div class="fr" style={{ '--n': 8 }}>{fracKeys(SIXTEENTHS)}</div>}
        </div>
      )}
      <div class="keys">
        {main.map((k) => (k === 'fn' ? fnKey : <KeyButton key={k.id} k={k} onDone={done} />))}
      </div>
    </div>
  );
}
