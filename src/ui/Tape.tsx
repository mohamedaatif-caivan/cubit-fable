// The tape: a running record of finished calculations.

import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { unpack } from '../engine';
import { formatAs, primaryFor, tape, type TapeEntry } from '../state';
import {
  clearTape, closeOverlay, copyFormatted, copyTape, deleteEntry, entryRow, entrySource, exportCsv, openOverlay,
  setInput, setNote, undo, undoStack, editor,
} from '../actions';
import { Icon, ReadBack, Value } from './parts';

/** Which line has its actions open. */
export const openEntry = signal<string | null>(null);

function timeText(t: number): string {
  const d = new Date(t);
  const now = new Date();
  const hm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return hm;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + hm;
}

function Expr({ e }: { e: TapeEntry }) {
  return e.read.length > 0 ? <ReadBack parts={e.read} /> : <span class="read">{entrySource(e)}</span>;
}

function Entry({ e, inSheet }: { e: TapeEntry; inSheet: boolean }) {
  const row = entryRow(e);
  const open = openEntry.value === e.id;
  const [editing, setEditing] = useState(false);
  const noteRef = useRef<HTMLInputElement>(null);
  const el = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (editing) noteRef.current?.focus();
  }, [editing]);
  useEffect(() => {
    if (open) el.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);

  const reuse = () => {
    setInput(entrySource(e) + (e.note ? '  # ' + e.note : ''));
    openEntry.value = null;
    if (inSheet) closeOverlay();
    editor.api?.focus();
  };

  return (
    <li class={'entry' + (open ? ' open' : '')} ref={el}>
      <button class="entry-main" aria-expanded={open} onClick={() => { openEntry.value = open ? null : e.id; }}>
        <span class="entry-expr"><Expr e={e} /></span>
        <span class="entry-ans"><Value f={row.f} /></span>
        {e.note && !editing && <span class="entry-note">{e.note}</span>}
      </button>
      {open && (
        <div class="entry-more">
          {editing ? (
            <form class="note-form" onSubmit={(ev) => { ev.preventDefault(); setNote(e.id, noteRef.current!.value.trim()); setEditing(false); }}>
              <input ref={noteRef} class="text" type="text" defaultValue={e.note} placeholder="Note, e.g. north wall plate"
                maxLength={120} aria-label="Note for this line"
                onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); setEditing(false); } }} />
              <button class="btn primary" type="submit">Save</button>
            </form>
          ) : null}
          {e.refs.length > 0 && (
            <p class="entry-refs">
              Used{' '}
              {e.refs.map((r, i) => {
                const q = unpack(r.value);
                return (
                  <span key={r.name}>
                    {i > 0 && ', '}
                    <span class="name">{r.name}</span> = <Value f={formatAs(q, primaryFor(q, null, null)).f} mark={false} />
                  </span>
                );
              })}{' '}
              at the time
            </p>
          )}
          {e.assumed && <p class="entry-refs assume">A number without a unit was given the unit of the rest of the sum.</p>}
          <p class="entry-time">{timeText(e.t)} · typed <code>{entrySource(e)}</code></p>
          <div class="entry-actions">
            <button class="btn" onClick={() => copyFormatted(row.f)}>Copy</button>
            <button class="btn" onClick={reuse} title="Put this calculation back in the input">Edit</button>
            <button class="btn" onClick={() => setEditing(!editing)}>Note</button>
            <button class="btn" onClick={() => openOverlay({ kind: 'save', entryId: e.id })} title="Save the answer as a named value">Save</button>
            <button class="btn danger" onClick={() => { openEntry.value = null; deleteEntry(e.id); }} aria-label="Delete this line">
              <Icon name="trash" size={18} />
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export function TapeTools() {
  const empty = tape.value.length === 0;
  return (
    <div class="tools">
      <button class="btn" disabled={undoStack.value.length === 0} onClick={undo} title="Undo (Ctrl+Z when the input is empty)">
        <Icon name="undo" size={18} />Undo
      </button>
      <button class="btn" disabled={empty} onClick={copyTape} title="Copy the whole tape for a spreadsheet">
        <Icon name="copy" size={18} />Copy
      </button>
      <button class="btn" disabled={empty} onClick={exportCsv} title="Download the tape as a CSV file">
        <Icon name="table" size={18} />CSV
      </button>
      <button class="btn" disabled={empty} onClick={clearTape} title="Clear the tape (Ctrl+Shift+Backspace)">
        <Icon name="trash" size={18} />Clear
      </button>
    </div>
  );
}

/** The full tape, newest first. Used as the desktop column and the phone sheet. */
export function TapeList({ inSheet }: { inSheet: boolean }) {
  const list = tape.value;
  if (list.length === 0) {
    return (
      <div class="blank">
        <p><strong>Nothing on the tape yet.</strong></p>
        <p>Press <kbd>=</kbd> or <kbd>Enter</kbd> to keep a calculation here. Add a note by typing <code># north wall</code> after it.</p>
      </div>
    );
  }
  return (
    <ol class="tape-list" reversed>
      {list.map((e) => <Entry key={e.id} e={e} inSheet={inSheet} />)}
    </ol>
  );
}

/** The last few lines above the input on a phone, like paper coming out of an adding machine. */
export function TapePreview() {
  const list = tape.value.slice(0, 12).reverse();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [tape.value]);
  if (list.length === 0) return <div class="preview" />;
  return (
    <div class="preview" ref={box}>
      <ol class="preview-list">
        {list.map((e) => {
          const row = entryRow(e);
          return (
            <li key={e.id}>
              <button class="pline" onClick={() => { openEntry.value = e.id; openOverlay({ kind: 'tape', focus: e.id }); }}>
                <span class="pline-expr"><Expr e={e} />{e.note && <span class="pline-note"> # {e.note}</span>}</span>
                <span class="pline-ans"><Value f={row.f} /></span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
