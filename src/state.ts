// App state: signals for everything the UI shows, persisted to localStorage.

import { signal, computed, effect, batch } from '@preact/signals';
import {
  calculate, DISPLAYS, display, displaysFor, formatQuantity, isDisplayId, pack, parseStep, unpack,
  type Calculation, type DisplayId, type Env, type Formatted, type PackedQuantity, type Quantity,
  type RoundMode, type RPart, type Rat,
} from './engine';

export interface UnitPref {
  id: DisplayId;
  on: boolean;
  /** Rounding step, as text ("1/16", "0.001", "5"). */
  step: string;
}

export type CopyFormat = 'shown' | 'number' | 'cad';

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  /** Every display format, in the user's order. */
  units: UnitPref[];
  roundMode: RoundMode;
  /** Give the answer in the unit the user started typing in. */
  answerInTyped: boolean;
  copyFormat: CopyFormat;
  keypad: 'auto' | 'on' | 'off';
  /** Let the phone's own keyboard open when the input is tapped. */
  deviceKeyboard: boolean;
  fractionKeys: 'both' | 'eighths' | 'none';
  haptics: boolean;
  showRuler: boolean;
  /** Read 12' - 6" (dash with spaces) as one length, as Revit writes it. */
  spacedDash: boolean;
}

export interface TapeEntry {
  id: string;
  /** When it was worked out (ms since epoch). */
  t: number;
  /** What was typed (without the note). */
  src: string;
  read: RPart[];
  note: string;
  value: PackedQuantity;
  to: DisplayId | null;
  typed: DisplayId | null;
  /** Saved values used, with what they were at the time. */
  refs: { name: string; value: PackedQuantity }[];
  /** A unit was assumed for a bare number. */
  assumed: boolean;
  /** Saved under this name when it was entered. */
  savedAs: string | null;
}

export interface SavedValue {
  name: string;
  value: PackedQuantity;
  /** The calculation it came from. */
  src: string;
  t: number;
}

export interface Data {
  settings: Settings;
  tape: TapeEntry[];
  values: SavedValue[];
  mem: PackedQuantity | null;
  ans: PackedQuantity | null;
}

export function defaultSettings(): Settings {
  return {
    theme: 'system',
    units: DISPLAYS.map((d) => ({ id: d.id, on: d.on, step: d.step })),
    roundMode: 'nearest',
    answerInTyped: true,
    copyFormat: 'shown',
    keypad: 'auto',
    deviceKeyboard: false,
    fractionKeys: 'eighths',
    haptics: true,
    showRuler: true,
    spacedDash: false,
  };
}

const KEY = 'cubit:v1';

function isPacked(p: unknown): p is PackedQuantity {
  if (!p || typeof p !== 'object') return false;
  try {
    unpack(p as PackedQuantity);
    return true;
  } catch {
    return false;
  }
}

/** Accepts anything (old versions, a hand-edited backup) and returns clean data. */
export function sanitize(raw: unknown): Data {
  const base = defaultSettings();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const s = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<string, unknown>;
  const pick = <T,>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

  // Units: keep the user's order and choices, drop unknown ids, add new ones.
  const units: UnitPref[] = [];
  if (Array.isArray(s.units)) {
    for (const u of s.units as Record<string, unknown>[]) {
      if (!u || typeof u.id !== 'string' || !isDisplayId(u.id) || u.id === 'other') continue;
      if (units.some((x) => x.id === u.id)) continue;
      const d = display(u.id);
      const step = typeof u.step === 'string' && parseStep(u.step, d.kind) ? u.step : d.step;
      units.push({ id: u.id, on: bool(u.on, d.on), step });
    }
  }
  for (const u of base.units) if (!units.some((x) => x.id === u.id)) units.push(u);

  const settings: Settings = {
    theme: pick(s.theme, ['system', 'light', 'dark'] as const, base.theme),
    units,
    roundMode: pick(s.roundMode, ['nearest', 'up', 'down'] as const, base.roundMode),
    answerInTyped: bool(s.answerInTyped, base.answerInTyped),
    copyFormat: pick(s.copyFormat, ['shown', 'number', 'cad'] as const, base.copyFormat),
    keypad: pick(s.keypad, ['auto', 'on', 'off'] as const, base.keypad),
    deviceKeyboard: bool(s.deviceKeyboard, base.deviceKeyboard),
    fractionKeys: pick(s.fractionKeys, ['both', 'eighths', 'none'] as const, base.fractionKeys),
    haptics: bool(s.haptics, base.haptics),
    showRuler: bool(s.showRuler, base.showRuler),
    spacedDash: bool(s.spacedDash, base.spacedDash),
  };

  const tape: TapeEntry[] = [];
  if (Array.isArray(r.tape)) {
    for (const e of r.tape as Record<string, unknown>[]) {
      if (!e || typeof e.src !== 'string' || !isPacked(e.value)) continue;
      const dispOrNull = (v: unknown): DisplayId | null => (typeof v === 'string' && isDisplayId(v) ? v : null);
      tape.push({
        id: typeof e.id === 'string' ? e.id : newId(),
        t: typeof e.t === 'number' ? e.t : Date.now(),
        src: e.src,
        read: Array.isArray(e.read) ? (e.read as RPart[]) : [],
        note: typeof e.note === 'string' ? e.note : '',
        value: e.value,
        to: dispOrNull(e.to),
        typed: dispOrNull(e.typed),
        refs: Array.isArray(e.refs)
          ? (e.refs as Record<string, unknown>[])
              .filter((x) => x && typeof x.name === 'string' && isPacked(x.value))
              .map((x) => ({ name: x.name as string, value: x.value as PackedQuantity }))
          : [],
        assumed: bool(e.assumed, false),
        savedAs: typeof e.savedAs === 'string' ? e.savedAs : null,
      });
    }
  }
  const values: SavedValue[] = [];
  if (Array.isArray(r.values)) {
    for (const v of r.values as Record<string, unknown>[]) {
      if (!v || typeof v.name !== 'string' || !validName(v.name) || !isPacked(v.value)) continue;
      if (values.some((x) => x.name === v.name)) continue;
      values.push({ name: v.name, value: v.value, src: typeof v.src === 'string' ? v.src : '', t: typeof v.t === 'number' ? v.t : Date.now() });
    }
  }
  return {
    settings, tape, values,
    mem: isPacked(r.mem) ? r.mem : null,
    ans: isPacked(r.ans) ? r.ans : null,
  };
}

export function validName(name: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(name);
}

let idCounter = 0;
export function newId(): string {
  idCounter += 1;
  return Date.now().toString(36) + '-' + idCounter.toString(36) + '-' + Math.floor(Math.random() * 46656).toString(36);
}

function load(): Data {
  try {
    const text = localStorage.getItem(KEY);
    return sanitize(text ? JSON.parse(text) : null);
  } catch {
    return sanitize(null);
  }
}

const initial = load();

export const settings = signal<Settings>(initial.settings);
export const tape = signal<TapeEntry[]>(initial.tape);
export const values = signal<SavedValue[]>(initial.values);
export const mem = signal<PackedQuantity | null>(initial.mem);
export const ans = signal<PackedQuantity | null>(initial.ans);

/** What is in the input right now. */
export const input = signal('');
/** True if storage could not be written (private mode, full disk). */
export const storageFailed = signal(false);

export function snapshot(): Data {
  return { settings: settings.value, tape: tape.value, values: values.value, mem: mem.value, ans: ans.value };
}

export function replaceAll(d: Data): void {
  batch(() => {
    settings.value = d.settings;
    tape.value = d.tape;
    values.value = d.values;
    mem.value = d.mem;
    ans.value = d.ans;
  });
}

effect(() => {
  const text = JSON.stringify({ v: 1, ...snapshot() });
  try {
    localStorage.setItem(KEY, text);
    storageFailed.value = false;
  } catch {
    storageFailed.value = true;
  }
});

// ── Derived state ────────────────────────────────────────────────────────

export const env = computed<Env>(() => {
  const vars: Record<string, Quantity> = {};
  for (const v of values.value) vars[v.name] = unpack(v.value);
  return {
    ans: ans.value ? unpack(ans.value) : null,
    mem: mem.value ? unpack(mem.value) : null,
    vars,
  };
});

/** The live reading of the input. */
export const calc = computed<Calculation>(() => {
  const c = calculate(input.value, env.value, { spacedDash: settings.value.spacedDash });
  // "ans + 10%" has no unit of its own: carry on in the unit ans was shown in.
  if (c.value && !c.typed && c.refs.length > 0) {
    const name = c.refs[0].name;
    const from = name === 'ans' ? ans.value : name === 'mem' ? mem.value : values.value.find((v) => '@' + v.name === name)?.value;
    const hint = from?.disp;
    if (hint && isDisplayId(hint) && hint !== 'other' && display(hint).dim === c.value.dim) c.typed = hint;
  }
  return c;
});

export interface Shown {
  value: Quantity;
  to: DisplayId | null;
  typed: DisplayId | null;
  /** live: from the input as typed. tape: the last finished calculation. */
  from: 'live' | 'tape';
}

/** The last good live value, kept on screen while the input is mid-edit. */
const lastLive = signal<Shown | null>(null);
effect(() => {
  const c = calc.value;
  if (c.value) lastLive.value = { value: c.value, to: c.to, typed: c.typed, from: 'live' };
  else if (c.empty && !c.error) lastLive.value = null;
});

export const shown = computed<Shown | null>(() => {
  const c = calc.value;
  if (c.value) return { value: c.value, to: c.to, typed: c.typed, from: 'live' };
  if (!c.empty || c.error) return lastLive.value;
  const last = tape.value[0];
  if (last) return { value: unpack(last.value), to: last.to, typed: last.typed, from: 'tape' };
  return null;
});

/** True when the answer on screen is from before the latest keystrokes. */
export const stale = computed(() => !calc.value.value && (!calc.value.empty || !!calc.value.error) && shown.value !== null);

export interface Row {
  id: DisplayId;
  step: Rat;
  stepText: string;
  f: Formatted;
}

export function prefFor(id: DisplayId): UnitPref {
  return settings.value.units.find((u) => u.id === id) ?? { id, on: true, step: display(id).step };
}

export function formatAs(q: Quantity, id: DisplayId): Row {
  const d = display(id);
  const pref = prefFor(id);
  const step = parseStep(pref.step, d.kind) ?? parseStep(d.step, d.kind)!;
  return { id, step, stepText: pref.step, f: formatQuantity(q, id, step, settings.value.roundMode) };
}

/** Which display leads for a value, given what was asked for and typed. */
export function primaryFor(q: Quantity, to: DisplayId | null, typed: DisplayId | null): DisplayId {
  if (q.dim < 0 || q.dim > 3) return 'other';
  if (to && display(to).dim === q.dim) return to;
  if (settings.value.answerInTyped && typed && display(typed).dim === q.dim) return typed;
  const first = settings.value.units.find((u) => u.on && display(u.id).dim === q.dim);
  return first ? first.id : displaysFor(q.dim)[0].id;
}

/** The answer in every unit the user has switched on, the leading one first. */
export function rowsFor(q: Quantity, to: DisplayId | null, typed: DisplayId | null): Row[] {
  const lead = primaryFor(q, to, typed);
  const ids: DisplayId[] = [lead];
  for (const u of settings.value.units) {
    if (u.on && u.id !== lead && display(u.id).dim === q.dim) ids.push(u.id);
  }
  return ids.map((id) => formatAs(q, id));
}

export const rows = computed<Row[]>(() => {
  const s = shown.value;
  return s ? rowsFor(s.value, s.to, s.typed) : [];
});

export function copyText(f: Formatted, format: CopyFormat = settings.value.copyFormat): string {
  return format === 'number' ? f.number : format === 'cad' ? f.cad : f.plain;
}

export { pack, unpack };
