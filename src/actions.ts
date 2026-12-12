// Everything the user can do, kept apart from how it is drawn.

import { signal, batch } from '@preact/signals';
import { add, sub, pack, unpack, display, isDisplayId, readText, type Quantity, type Formatted, type DisplayId } from './engine';
import {
  ans, calc, copyText, formatAs, input, mem, newId, primaryFor, replaceAll, sanitize, settings, shown, snapshot,
  tape, validName, values, type CopyFormat, type Data, type TapeEntry, type Settings,
} from './state';

// ── Toasts ───────────────────────────────────────────────────────────────

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error' | 'ok';
  action?: { label: string; run: () => void };
  sticky?: boolean;
}
export const toasts = signal<Toast[]>([]);
let toastId = 0;

export function toast(text: string, opts: Partial<Omit<Toast, 'id' | 'text'>> = {}): number {
  toastId += 1;
  const t: Toast = { id: toastId, text, kind: opts.kind ?? 'info', action: opts.action, sticky: opts.sticky };
  // One at a time is enough on a phone; keep sticky ones.
  toasts.value = [...toasts.value.filter((x) => x.sticky), t];
  if (!t.sticky) setTimeout(() => dismissToast(t.id), opts.action ? 7000 : 2600);
  return t.id;
}
export function dismissToast(id: number): void {
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

// ── Overlays, wired to the Back button ───────────────────────────────────

export type Overlay =
  | { kind: 'tape'; focus?: string }
  | { kind: 'values' }
  | { kind: 'settings' }
  | { kind: 'help' }
  | { kind: 'convert' }
  | { kind: 'save'; entryId: string | null }
  | { kind: 'confirm'; title: string; body: string; yes: string; run: () => void };

export const overlays = signal<Overlay[]>([]);
/** Where the keyboard focus was when each overlay opened, to hand it back. */
const returnFocus: (HTMLElement | null)[] = [];

export function openOverlay(o: Overlay): void {
  const active = document.activeElement;
  returnFocus[overlays.value.length] = active instanceof HTMLElement && active !== document.body ? active : null;
  overlays.value = [...overlays.value, o];
  try {
    history.pushState({ cubit: overlays.value.length }, '');
  } catch {
    /* history can be unavailable in odd embeds; the close buttons still work */
  }
}

function shrinkTo(depth: number): void {
  if (depth >= overlays.value.length) return;
  const back = returnFocus[depth];
  returnFocus.length = depth;
  overlays.value = overlays.value.slice(0, depth);
  // After the overlay has left the page, put the focus back where it was.
  setTimeout(() => {
    if (overlays.value.length !== depth) return;
    if (back && back.isConnected) back.focus({ preventScroll: true });
    else if (depth === 0 && back) editor.api?.focus();
  }, 0);
}

/** Close the top overlay (same as pressing Back). */
export function closeOverlay(): void {
  if (overlays.value.length === 0) return;
  if (history.state && typeof history.state.cubit === 'number') history.back();
  else shrinkTo(overlays.value.length - 1);
}

export function initOverlays(): void {
  try {
    if (history.state && history.state.cubit) history.replaceState(null, '');
  } catch { /* ignore */ }
  window.addEventListener('popstate', (e) => {
    const depth = e.state && typeof e.state.cubit === 'number' ? e.state.cubit : 0;
    shrinkTo(depth);
  });
}

// ── Undo ─────────────────────────────────────────────────────────────────

interface UndoStep {
  label: string;
  before: Data;
}
export const undoStack = signal<UndoStep[]>([]);

/** Run a change to the tape / saved values and make it undoable. */
export function undoable(label: string, change: () => void, announce = true): void {
  const before = snapshot();
  change();
  undoStack.value = [...undoStack.value.slice(-29), { label, before }];
  if (announce) toast(label, { action: { label: 'Undo', run: undo } });
}

export function undo(): void {
  const step = undoStack.value[undoStack.value.length - 1];
  if (!step) {
    toast('Nothing to undo');
    return;
  }
  undoStack.value = undoStack.value.slice(0, -1);
  // Settings are not part of undo: only the tape, values, memory and ans.
  replaceAll({ ...step.before, settings: settings.value });
  toast('Undone: ' + step.label.toLowerCase());
}

// ── The editor (the component registers itself here) ─────────────────────

export interface EditorApi {
  insert(text: string): void;
  replaceBefore(count: number, text: string): void;
  backspace(): void;
  set(text: string): void;
  move(delta: number): void;
  focus(): void;
  before(): string;
}
export const editor: { api: EditorApi | null } = { api: null };
export const shake = signal(0);

export function setInput(text: string): void {
  if (editor.api) editor.api.set(text);
  else input.value = text;
}

// ── Finishing a calculation ──────────────────────────────────────────────

const recallState: { index: number; draft: string } = { index: -1, draft: '' };

export function commit(): boolean {
  const c = calc.value;
  if (c.empty && !c.error) return false;
  if (c.error || !c.value) {
    shake.value += 1;
    buzz(30);
    return false;
  }
  const value = c.value;
  const noteAt = c.src.indexOf('#');
  const src = (noteAt >= 0 ? c.src.slice(0, noteAt) : c.src).trim();
  const entry: TapeEntry = {
    id: newId(),
    t: Date.now(),
    src,
    read: c.read,
    note: c.note,
    value: pack(value),
    to: c.to,
    typed: c.typed,
    refs: c.refs.map((r) => ({ name: r.name, value: pack(r.value) })),
    assumed: c.assumptions.length > 0,
    savedAs: c.assign,
  };
  const disp = primaryFor(value, c.to, c.typed);
  undoable('Added to tape', () => {
    batch(() => {
      tape.value = [entry, ...tape.value].slice(0, 500);
      ans.value = { ...entry.value, disp };
      if (c.assign) putValue(c.assign, value, src, disp);
    });
  }, false);
  if (c.assign) toast('Saved as @' + c.assign, { kind: 'ok' });
  recallState.index = -1;
  setInput('');
  return true;
}

/** Up / down arrows walk back through what was typed before. */
export function recall(direction: -1 | 1): void {
  const list = tape.value;
  if (recallState.index === -1) {
    if (direction === 1) return;
    recallState.draft = input.value;
  }
  const next = recallState.index - direction;
  if (next < -1 || next >= list.length) return;
  recallState.index = next;
  if (next === -1) setInput(recallState.draft);
  else {
    const e = list[next];
    setInput((e.savedAs ? '@' + e.savedAs + ' = ' : '') + e.src + (e.note ? '  # ' + e.note : ''));
  }
}
export function resetRecall(): void {
  recallState.index = -1;
}

// ── Tape ─────────────────────────────────────────────────────────────────

export function entryRow(e: TapeEntry) {
  const q = unpack(e.value);
  return formatAs(q, primaryFor(q, e.to, e.typed));
}

export function deleteEntry(id: string): void {
  undoable('Line removed', () => {
    tape.value = tape.value.filter((e) => e.id !== id);
  });
}

export function setNote(id: string, note: string): void {
  tape.value = tape.value.map((e) => (e.id === id ? { ...e, note } : e));
}

export function clearTape(): void {
  if (tape.value.length === 0) return;
  undoable('Tape cleared', () => {
    tape.value = [];
  });
}

export function entrySource(e: TapeEntry): string {
  return (e.savedAs ? '@' + e.savedAs + ' = ' : '') + e.src;
}

function csvCell(text: string): string {
  // Stop a spreadsheet from running a cell as a formula.
  const safe = /^[=+\-@\t]/.test(text) ? ' ' + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function stamp(t: number): [string, string] {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return [`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, `${p(d.getHours())}:${p(d.getMinutes())}`];
}

export function refsText(e: TapeEntry): string {
  return e.refs
    .map((r) => {
      const q = unpack(r.value);
      return r.name + ' = ' + formatAs(q, primaryFor(q, null, null)).f.plain;
    })
    .join('; ');
}

export function tapeCsv(): string {
  const head = ['Line', 'Date', 'Time', 'Calculation', 'Read as', 'Answer', 'Number', 'Unit', 'Rounded', 'Note', 'Saved values used'];
  const lines = [head.map(csvCell).join(',')];
  const list = tape.value.slice().reverse();
  list.forEach((e, i) => {
    const row = entryRow(e);
    const [date, time] = stamp(e.t);
    lines.push([
      String(i + 1), date, time, csvCell(entrySource(e)), csvCell(readText(e.read)), csvCell(row.f.plain),
      row.f.number, csvCell(row.f.unitSymbol), row.f.exact ? 'no' : 'yes', csvCell(e.note), csvCell(refsText(e)),
    ].join(','));
  });
  return '﻿' + lines.join('\r\n') + '\r\n';
}

/** Tab-separated, so it drops straight into spreadsheet cells. */
export function tapeTsv(): string {
  const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ');
  return tape.value
    .slice()
    .reverse()
    .map((e) => {
      const row = entryRow(e);
      return [clean(entrySource(e)), copyText(row.f), clean(e.note)].join('\t');
    })
    .join('\n');
}

export function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function today(): string {
  return stamp(Date.now())[0];
}

export function exportCsv(): void {
  if (tape.value.length === 0) {
    toast('The tape is empty');
    return;
  }
  download(`cubit-tape-${today()}.csv`, tapeCsv(), 'text/csv;charset=utf-8');
  toast('Tape exported as CSV', { kind: 'ok' });
}

// ── Clipboard ────────────────────────────────────────────────────────────

export async function copy(text: string, label?: string): Promise<void> {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // Older browsers and non-secure pages: fall back to a hidden field.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
  }
  if (ok) {
    buzz(8);
    toast('Copied  ' + (label ?? text), { kind: 'ok' });
  } else toast('Couldn’t copy. Select the text and copy it by hand.', { kind: 'error' });
}

export function copyFormatted(f: Formatted, format?: CopyFormat): void {
  void copy(copyText(f, format));
}

export function copyTape(): void {
  if (tape.value.length === 0) {
    toast('The tape is empty');
    return;
  }
  void copy(tapeTsv(), tape.value.length + (tape.value.length === 1 ? ' line' : ' lines') + ' for a spreadsheet');
}

// ── Saved values and memory ──────────────────────────────────────────────

export function nextName(): string {
  const used = new Set(values.value.map((v) => v.name));
  for (let i = 0; i < 26; i += 1) {
    const n = String.fromCharCode(65 + i);
    if (!used.has(n)) return n;
  }
  for (let i = 1; ; i += 1) if (!used.has('A' + i)) return 'A' + i;
}

function putValue(name: string, q: Quantity, src: string, disp?: DisplayId): void {
  const item = { name, value: { ...pack(q), disp }, src, t: Date.now() };
  const exists = values.value.some((v) => v.name === name);
  values.value = exists ? values.value.map((v) => (v.name === name ? item : v)) : [...values.value, item];
}

export function saveValue(name: string, q: Quantity, src: string, disp?: DisplayId): boolean {
  if (!validName(name)) {
    toast('Names start with a letter, then letters, numbers or _', { kind: 'error' });
    return false;
  }
  const replacing = values.value.some((v) => v.name === name);
  undoable(replacing ? 'Replaced @' + name : 'Saved as @' + name, () => putValue(name, q, src, disp));
  return true;
}

export function renameValue(from: string, to: string): boolean {
  if (from === to) return true;
  if (!validName(to)) {
    toast('Names start with a letter, then letters, numbers or _', { kind: 'error' });
    return false;
  }
  if (values.value.some((v) => v.name === to)) {
    toast('@' + to + ' is already used', { kind: 'error' });
    return false;
  }
  undoable('Renamed to @' + to, () => {
    values.value = values.value.map((v) => (v.name === from ? { ...v, name: to } : v));
  });
  return true;
}

export function deleteValue(name: string): void {
  undoable('Removed @' + name, () => {
    values.value = values.value.filter((v) => v.name !== name);
  });
}

export function memoryAdd(sign: 1 | -1): void {
  const s = shown.value;
  if (!s) {
    toast('Nothing to add to memory yet');
    return;
  }
  const cur = mem.value ? unpack(mem.value) : null;
  if (cur && cur.dim !== s.value.dim) {
    toast('Memory holds a different kind of value. Clear it first (MC).', { kind: 'error' });
    return;
  }
  const v = s.value;
  const r = cur ? (sign === 1 ? add(cur.r, v.r) : sub(cur.r, v.r)) : sign === 1 ? v.r : sub({ n: 0n, d: 1n }, v.r);
  const fams = cur ? [...new Set([...cur.fams, ...v.fams])] : v.fams;
  const next: Quantity = { r, dim: v.dim, approx: v.approx || !!cur?.approx, fams };
  const disp = mem.value?.disp ?? primaryFor(next, s.to, s.typed);
  mem.value = { ...pack(next), disp };
  const row = formatAs(next, primaryFor(next, null, isDisplayId(disp) ? disp : null));
  toast('Memory: ' + row.f.plain, { kind: 'ok' });
  buzz(8);
}

export function memoryClear(): void {
  if (!mem.value) return;
  undoable('Memory cleared', () => {
    mem.value = null;
  });
}

// ── Backup and restore ───────────────────────────────────────────────────

export function backup(): void {
  const body = JSON.stringify({ app: 'cubit', v: 1, saved: new Date().toISOString(), ...snapshot() }, null, 2);
  download(`cubit-backup-${today()}.json`, body, 'application/json');
  toast('Backup saved to your downloads', { kind: 'ok' });
}

export async function restore(file: File): Promise<void> {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    toast('That file isn’t a Cubit backup', { kind: 'error' });
    return;
  }
  if (!raw || typeof raw !== 'object' || (raw as { app?: unknown }).app !== 'cubit') {
    toast('That file isn’t a Cubit backup', { kind: 'error' });
    return;
  }
  const data = sanitize(raw);
  const before = snapshot();
  replaceAll(data);
  undoStack.value = [...undoStack.value, { label: 'Restore', before }];
  toast(`Restored ${data.tape.length} tape lines and ${data.values.length} saved values`, {
    kind: 'ok',
    action: {
      label: 'Undo',
      run: () => {
        replaceAll(before);
        toast('Restore undone');
      },
    },
  });
}

export function eraseEverything(): void {
  const before = snapshot();
  replaceAll(sanitize(null));
  undoStack.value = [];
  setInput('');
  toast('Everything erased', { action: { label: 'Undo', run: () => replaceAll(before) } });
}

export function updateSettings(patch: Partial<Settings>): void {
  settings.value = { ...settings.value, ...patch };
}

export function buzz(ms: number): void {
  if (!settings.value.haptics) return;
  try {
    navigator.vibrate?.(ms);
  } catch { /* not supported */ }
}

export function labelFor(id: DisplayId): string {
  return display(id).label;
}
