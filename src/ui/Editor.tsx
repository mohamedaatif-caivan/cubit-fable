// The input: a real text field (so the caret, selection and paste all work
// as usual) with a coloured copy of the text laid exactly on top of it that
// shows how each character was read.

import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { ans, calc, input, settings } from '../state';
import { commit, editor, recall, resetRecall, shake, type EditorApi } from '../actions';
import { unit, type Calculation, type UnitId } from '../engine';
import { ReadBack } from './parts';

interface Seg {
  text: string;
  cls: string;
}

const TOKEN_CLASS: Record<string, string> = {
  num: 't-n', unit: 't-u', op: 't-o', word: 't-w', ref: 't-r', note: 't-c', bad: 't-b',
};

/** Cut the input into runs that share the same reading. */
function segments(c: Calculation): Seg[] {
  const src = c.src;
  const toks = c.parsed.tokens.filter((t) => t.k !== 'end');
  const qtys = c.parsed.qtys.filter((q) => q.hasUnit);
  const assumed = c.assumptions;
  const err = c.error && !c.error.incomplete && c.error.e > c.error.s ? c.error : null;

  const cuts = new Set<number>([0, src.length]);
  for (const t of toks) { cuts.add(t.s); cuts.add(t.e); }
  for (const q of qtys) { cuts.add(q.s); cuts.add(q.e); }
  for (const a of assumed) { cuts.add(a.s); cuts.add(a.e); }
  if (err) { cuts.add(err.s); cuts.add(err.e); }
  const points = [...cuts].filter((p) => p >= 0 && p <= src.length).sort((a, b) => a - b);

  const out: Seg[] = [];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const cls: string[] = [];
    const tok = toks.find((t) => t.s <= a && t.e >= b);
    if (tok) cls.push(TOKEN_CLASS[tok.k] ?? '');
    const q = qtys.find((x) => x.s <= a && x.e >= b);
    if (q) {
      cls.push('q');
      if (q.s === a) cls.push('q-s');
      if (q.e === b) cls.push('q-e');
    }
    if (assumed.some((x) => x.s <= a && x.e >= b)) cls.push('as');
    if (err && err.s <= a && err.e >= b) cls.push('err');
    out.push({ text: src.slice(a, b), cls: cls.join(' ') });
  }
  return out;
}

const AUTO_ANS = /^[+*/^x×÷%]$/;

/** What to type for a unit, and how to show it on a button. */
function unitText(id: UnitId): { type: string; show: string } {
  if (id === 'ft') return { type: "'", show: '′' };
  if (id === 'in') return { type: '"', show: '″' };
  return { type: unit(id).symbol, show: ' ' + unit(id).symbol };
}

export function Editor() {
  const ta = useRef<HTMLTextAreaElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const c = calc.value;
  const s = settings.value;

  useLayoutEffect(() => {
    const el = ta.current!;
    const sync = () => {
      input.value = el.value;
    };
    const keepFocus = () => {
      // Touch devices only get a caret (never a keyboard) unless they asked for one.
      el.focus({ preventScroll: true });
    };
    const api: EditorApi = {
      insert(text) {
        el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
        sync();
        keepFocus();
      },
      replaceBefore(count, text) {
        const start = Math.max(0, el.selectionStart - count);
        el.setRangeText(text, start, el.selectionEnd, 'end');
        sync();
        keepFocus();
      },
      backspace() {
        if (el.selectionStart !== el.selectionEnd) {
          el.setRangeText('', el.selectionStart, el.selectionEnd, 'end');
        } else {
          const before = el.value.slice(0, el.selectionStart);
          const m =
            /(?: [+−×÷] | to [a-z'"²³ -]*|ans|mem|sqrt\(|√\(|@[A-Za-z][A-Za-z0-9_]*| ?\^[23]|[A-Za-z]+[²³]?)$/.exec(before);
          const n = m ? m[0].length : 1;
          el.setRangeText('', Math.max(0, el.selectionStart - n), el.selectionStart, 'end');
        }
        sync();
        keepFocus();
      },
      set(text) {
        el.value = text;
        el.setSelectionRange(text.length, text.length);
        sync();
      },
      move(delta) {
        const p = Math.min(el.value.length, Math.max(0, el.selectionStart + delta));
        el.setSelectionRange(p, p);
        keepFocus();
      },
      focus: keepFocus,
      before: () => el.value.slice(0, el.selectionStart),
    };
    editor.api = api;
    return () => {
      editor.api = null;
    };
  }, []);

  // Keep the field in step when the text is changed from elsewhere.
  useLayoutEffect(() => {
    const el = ta.current!;
    if (el.value !== input.value) {
      el.value = input.value;
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [input.value]);

  // A refused "=" gives the field a short shake.
  useEffect(() => {
    if (shake.value === 0) return;
    const el = field.current!;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }, [shake.value]);

  const onInput = () => {
    const el = ta.current!;
    let v = el.value;
    if (/[\r\n]/.test(v)) {
      v = v.replace(/\s*[\r\n]+\s*/g, ' ');
      el.value = v;
    }
    // Starting with an operator carries on from the last answer.
    if (input.value === '' && AUTO_ANS.test(v) && ans.value) {
      v = v === '%' ? 'ans' + v : 'ans ' + v + ' ';
      el.value = v;
      el.setSelectionRange(v.length, v.length);
    }
    resetRecall();
    input.value = v;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      commit();
    } else if (e.key === 'ArrowUp' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      recall(-1);
    } else if (e.key === 'ArrowDown' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      recall(1);
    }
  };

  const hard = c.error && !c.error.incomplete ? c.error : null;
  const soft = c.error && c.error.incomplete && !c.empty ? c.error : null;
  const assumed = c.assumptions.length > 0;

  return (
    <div class={'editor' + (hard ? ' has-error' : '')}>
      <div class="field" ref={field}>
        <div class="hl" aria-hidden="true">
          {segments(c).map((seg, i) => (seg.cls ? <span key={i} class={seg.cls}>{seg.text}</span> : seg.text))}
          {'​'}
        </div>
        <textarea
          ref={ta}
          class="ta"
          rows={1}
          spellcheck={false}
          autocapitalize="off"
          autocomplete="off"
          autocorrect="off"
          inputMode={s.deviceKeyboard ? 'text' : 'none'}
          enterkeyhint="done"
          aria-label="Calculation"
          aria-describedby="reading"
          aria-invalid={hard ? 'true' : 'false'}
          placeholder={`5' 6 1/2" + 3'-2 3/4"`}
          onInput={onInput}
          onKeyDown={onKeyDown}
        />
      </div>
      <div class="reading" id="reading" aria-live="polite">
        {hard ? (
          <>
            <span class="msg error">{hard.message}</span>
            {/^[\d.,/ ]+$/.test(c.src.slice(hard.s, hard.e)) && hard.fixes.map((id) => {
              const u = unitText(id);
              const fixed = c.src.slice(0, hard.e) + u.type + c.src.slice(hard.e);
              return (
                <button key={id} class="fix" onClick={() => { editor.api?.set(fixed); editor.api?.focus(); }}>
                  {c.src.slice(hard.s, hard.e).trim()}{u.show}
                </button>
              );
            })}
          </>
        ) : soft ? (
          <span class="msg soft">{soft.message}…</span>
        ) : c.read.length > 0 ? (
          <>
            <span class="lbl">Read as</span>
            <ReadBack parts={c.read} />
            {c.note && <span class="notechip"># {c.note}</span>}
            {assumed && <span class="assume">unit assumed</span>}
          </>
        ) : (
          <span class="msg hint">Type a length the way it’s written on the drawing</span>
        )}
      </div>
    </div>
  );
}
