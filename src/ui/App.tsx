import { useEffect, useState } from 'preact/hooks';
import { input, rows, settings, tape, values } from '../state';
import {
  clearTape, closeOverlay, commit, copyFormatted, dismissToast, editor, exportCsv, memoryAdd, openOverlay, overlays,
  setInput, toasts, undo,
} from '../actions';
import { Answer } from './Answer';
import { Editor } from './Editor';
import { Keypad } from './Keypad';
import { Overlays } from './Sheets';
import { TapeList, TapePreview, TapeTools } from './Tape';
import { ValuesPanel } from './Values';
import { Icon, Logo } from './parts';

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const update = () => setOn(m.matches);
    update();
    m.addEventListener('change', update);
    return () => m.removeEventListener('change', update);
  }, [query]);
  return on;
}

function Toasts() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      {toasts.value.map((t) => (
        <div key={t.id} class={'toast t-' + t.kind}>
          <span>{t.text}</span>
          {t.action && (
            <button class="toast-act" onClick={() => { dismissToast(t.id); t.action!.run(); }}>{t.action.label}</button>
          )}
          {t.sticky && <button class="icon-btn" aria-label="Dismiss" onClick={() => dismissToast(t.id)}><Icon name="close" size={18} /></button>}
        </div>
      ))}
    </div>
  );
}

function isOtherField(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.tagName === 'INPUT' || el.tagName === 'SELECT') return true;
  return el.tagName === 'TEXTAREA' && !el.classList.contains('ta');
}

export function App() {
  const landscape = useMedia('(orientation: landscape) and (max-height: 540px)');
  const wide = useMedia('(min-width: 960px) and (min-height: 541px)');
  const coarse = useMedia('(pointer: coarse)');
  const dark = useMedia('(prefers-color-scheme: dark)');
  const s = settings.value;
  const showPad = s.keypad === 'on' || (s.keypad === 'auto' && coarse);
  const theme = s.theme === 'system' ? (dark ? 'dark' : 'light') : s.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101214' : '#F4F2EC');
  }, [theme]);

  // With a real keyboard the calculation should be ready to type into.
  useEffect(() => {
    if (!coarse) editor.api?.focus();
  }, [coarse]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const open = overlays.value.length > 0;
      const key = e.key.toLowerCase();

      if (e.key === 'Escape') {
        if (open) {
          e.preventDefault();
          closeOverlay();
        } else if (input.value !== '') {
          e.preventDefault();
          setInput('');
        }
        return;
      }
      if (e.key === 'F1') {
        e.preventDefault();
        if (open && overlays.value[overlays.value.length - 1].kind === 'help') closeOverlay();
        else openOverlay({ kind: 'help' });
        return;
      }
      if (mod && e.key === ',') {
        e.preventDefault();
        if (!open) openOverlay({ kind: 'settings' });
        return;
      }
      if (open || isOtherField(e.target)) return;

      if (mod && !e.shiftKey && !e.altKey && key === 'c') {
        const ta = document.querySelector<HTMLTextAreaElement>('.ta');
        const selecting = (window.getSelection()?.toString() ?? '') !== '' || (ta !== null && ta.selectionStart !== ta.selectionEnd);
        if (!selecting && rows.value.length > 0) {
          e.preventDefault();
          copyFormatted(rows.value[0].f);
        }
        return;
      }
      if (mod && key === 's') {
        e.preventDefault();
        if (rows.value.length > 0) openOverlay({ kind: 'save', entryId: null });
        return;
      }
      if (mod && !e.shiftKey && key === 'z' && input.value === '') {
        e.preventDefault();
        undo();
        return;
      }
      if (mod && e.shiftKey && e.key === 'Backspace') {
        e.preventDefault();
        clearTape();
        return;
      }
      if (mod && key === 'e') {
        e.preventDefault();
        exportCsv();
        return;
      }
      if (e.altKey && !mod && /^Digit[1-9]$/.test(e.code)) {
        const row = rows.value[Number(e.code.slice(5)) - 1];
        if (row) {
          e.preventDefault();
          copyFormatted(row.f, e.shiftKey ? 'number' : undefined);
        }
        return;
      }
      if (e.altKey && !mod && e.code === 'KeyM') {
        e.preventDefault();
        memoryAdd(e.shiftKey ? -1 : 1);
        return;
      }

      // Typing anywhere goes into the calculation.
      const el = e.target as HTMLElement | null;
      const inEditor = el instanceof HTMLTextAreaElement && el.classList.contains('ta');
      if (inEditor || mod || e.altKey || !editor.api) return;
      const onButton = el instanceof HTMLElement && (el.tagName === 'BUTTON' || el.tagName === 'A');
      if (e.key.length === 1 && !(onButton && e.key === ' ')) {
        e.preventDefault();
        editor.api.insert(e.key);
      } else if (e.key === 'Enter' && !onButton) {
        e.preventDefault();
        commit();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        editor.api.backspace();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const layout = wide ? 'wide' : landscape && showPad ? 'land' : 'tall';
  // A keyboard user in a narrow window (beside a spreadsheet): input on top, full tape below.
  const stacked = !wide && !showPad;
  const count = tape.value.length;

  return (
    <div class={`app ${layout} ${showPad ? 'has-pad' : 'no-pad'}`}>
      <header class="bar">
        <div class="brand"><Logo /><span>Cubit</span></div>
        <nav class="bar-nav" aria-label="Sections">
          {!wide && !stacked && (
            <button class="bar-btn" onClick={() => openOverlay({ kind: 'tape' })} aria-label={`Tape, ${count} lines`}>
              <Icon name="tape" /><span class="bar-label">Tape</span>{count > 0 && <span class="badge">{count > 99 ? '99+' : count}</span>}
            </button>
          )}
          {!wide && (
            <button class="bar-btn" onClick={() => openOverlay({ kind: 'values' })} aria-label={`Saved values, ${values.value.length}`}>
              <Icon name="bookmark" /><span class="bar-label">Saved</span>
            </button>
          )}
          <button class="bar-btn" onClick={() => openOverlay({ kind: 'help' })} aria-label="Help" title="Help (F1)">
            <Icon name="help" /><span class="bar-label">Help</span>
          </button>
          <button class="bar-btn" onClick={() => openOverlay({ kind: 'settings' })} aria-label="Settings" title="Settings (Ctrl+,)">
            <Icon name="gear" /><span class="bar-label">Settings</span>
          </button>
        </nav>
      </header>

      {wide && (
        <section class="col tapecol" aria-label="Tape">
          <header class="col-head">
            <h2>Tape</h2>
            <TapeTools />
          </header>
          <div class="col-body"><TapeList inSheet={false} /></div>
        </section>
      )}

      <main class="main" onClick={(e) => {
        // Clicking empty space puts the cursor back in the calculation.
        if (!coarse && e.target === e.currentTarget) editor.api?.focus();
      }}>
        {!wide && !stacked && <TapePreview />}
        <div class="calc">
          <Editor />
          <Answer />
        </div>
        {stacked && (
          <section class="stack-tape" aria-label="Tape">
            <header class="col-head">
              <h2>Tape</h2>
              <TapeTools />
            </header>
            <TapeList inSheet={false} />
          </section>
        )}
      </main>

      {showPad && <Keypad landscape={landscape} />}

      {wide && (
        <aside class="col side" aria-label="Saved values and memory">
          <div class="col-body"><ValuesPanel onUse={() => editor.api?.focus()} /></div>
          <p class="side-tip"><kbd>Enter</kbd> adds to the tape · <kbd>↑</kbd> recalls · <kbd>F1</kbd> help</p>
        </aside>
      )}

      <Overlays />
      <Toasts />
    </div>
  );
}
