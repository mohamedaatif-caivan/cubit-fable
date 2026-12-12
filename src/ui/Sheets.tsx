// Everything that opens over the calculator: tape, saved values, settings,
// help, the unit picker and small dialogs. The Back button closes them.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  DISPLAYS, calculate, display, parseStep, unpack,
  type Display, type DisplayId, type RoundMode,
} from '../engine';
import {
  calc, copyText, defaultSettings, env, formatAs, input, primaryFor, rowsFor, settings, shown, storageFailed, tape,
  values, validName, type CopyFormat, type Settings, type UnitPref,
} from '../state';
import {
  backup, closeOverlay, editor, eraseEverything, nextName, openOverlay, overlays, restore, saveValue, setInput,
  updateSettings, type Overlay,
} from '../actions';
import { runSelfTest, type SelfTestReport } from '../selftest/run';
import { applyUpdate, checkForUpdate, swState } from '../pwa';
import { Frac, Icon, ReadBack, Value } from './parts';
import { TapeList, TapeTools } from './Tape';
import { ValuesPanel } from './Values';

function Sheet({ title, children, size = 'tall', tools }: {
  title: string; children: ComponentChildren; size?: 'tall' | 'small'; tools?: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const first = el.querySelector<HTMLElement>('[data-autofocus]') ?? el;
    first.focus({ preventScroll: true });
  }, []);
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const items = ref.current!.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select, textarea, a[href], [tabindex="0"]',
    );
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  return (
    <div class="scrim" onClick={(e) => { if (e.target === e.currentTarget) closeOverlay(); }}>
      <div class={'sheet sheet-' + size} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onKeyDown={trap}>
        <header class="sheet-head">
          <h2>{title}</h2>
          {tools}
          <button class="icon-btn" aria-label="Close" onClick={closeOverlay}><Icon name="close" /></button>
        </header>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}

// ── Convert-to picker ────────────────────────────────────────────────────

const TARGETS: { dim: number; title: string; items: [string, string][] }[] = [
  { dim: 1, title: 'Length', items: [['ft-in', 'ft-in'], ['in', 'in'], ['ft', 'ft'], ['yd', 'yd'], ['mm', 'mm'], ['cm', 'cm'], ['m', 'm']] },
  { dim: 2, title: 'Area', items: [['ft²', 'ft²'], ['in²', 'in²'], ['yd²', 'yd²'], ['m²', 'm²']] },
  { dim: 3, title: 'Volume', items: [['ft³', 'ft³'], ['yd³', 'yd³'], ['m³', 'm³'], ['L', 'L']] },
];

function ConvertSheet() {
  const dim = shown.value && shown.value.from === 'live' ? shown.value.value.dim : null;
  const groups = dim && dim >= 1 && dim <= 3 ? TARGETS.filter((g) => g.dim === dim) : TARGETS;
  const pick = (unit: string) => {
    const cur = input.value.replace(/\s*(?:\bto\b|\bas\b|->|→).*$/i, '').trimEnd();
    setInput((cur === '' && tape.value.length ? 'ans' : cur) + ' to ' + unit);
    closeOverlay();
  };
  return (
    <Sheet title="Convert the answer to" size="small">
      {groups.map((g) => (
        <div key={g.dim} class="pick-group">
          {groups.length > 1 && <h3>{g.title}</h3>}
          <div class="pick-grid">
            {g.items.map(([text, label], i) => (
              <button key={text} class="btn big" data-autofocus={i === 0 && g === groups[0] ? '' : undefined} onClick={() => pick(text)}>{label}</button>
            ))}
          </div>
        </div>
      ))}
    </Sheet>
  );
}

// ── Save as a named value ────────────────────────────────────────────────

function SaveSheet({ entryId }: { entryId: string | null }) {
  const entry = entryId ? tape.value.find((e) => e.id === entryId) : null;
  const q = entry ? unpack(entry.value) : shown.value?.value ?? null;
  const src = entry ? entry.src : calc.value.value ? input.value.split('#')[0].trim() : tape.value[0]?.src ?? '';
  const [name, setName] = useState(nextName());
  if (!q) {
    return <Sheet title="Save as a value" size="small"><p class="blank">There is no answer to save yet.</p></Sheet>;
  }
  const row = formatAs(q, primaryFor(q, entry?.to ?? null, entry?.typed ?? shown.value?.typed ?? null));
  const clean = name.trim().replace(/^@/, '');
  const ok = validName(clean);
  const exists = values.value.some((v) => v.name === clean);
  return (
    <Sheet title="Save as a value" size="small">
      <form class="save-form" onSubmit={(e) => {
        e.preventDefault();
        if (saveValue(clean, q, src, row.id)) closeOverlay();
      }}>
        <p class="save-what"><Value f={row.f} /></p>
        <label class="field-row">
          <span class="at">@</span>
          <input class="text" data-autofocus value={name} maxLength={24} autocapitalize="off" autocomplete="off" spellcheck={false}
            aria-label="Name" onInput={(e) => setName(e.currentTarget.value)} ref={(el) => { if (el && name === nextName()) el.select(); }} />
          <button class="btn primary" type="submit" disabled={!ok}>{exists ? 'Replace' : 'Save'}</button>
        </label>
        <p class="hint">
          {!ok ? 'Start with a letter; then letters, numbers or _.'
            : exists ? `@${clean} already exists and will be replaced. Tape lines that used it keep the old value.`
            : <>Use it later as <code>@{clean}</code>, for example <code>@{clean} x 2</code>.</>}
        </p>
      </form>
    </Sheet>
  );
}

function ConfirmSheet({ o }: { o: Extract<Overlay, { kind: 'confirm' }> }) {
  return (
    <Sheet title={o.title} size="small">
      <p>{o.body}</p>
      <div class="confirm-actions">
        <button class="btn" data-autofocus onClick={closeOverlay}>Cancel</button>
        <button class="btn danger solid" onClick={() => { closeOverlay(); o.run(); }}>{o.yes}</button>
      </div>
    </Sheet>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────

function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: [T, string][]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div class="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} class={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ComponentChildren }) {
  return (
    <label class="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span class="toggle-track" aria-hidden="true"><span /></span>
      <span class="toggle-text">{children}</span>
    </label>
  );
}

const STEP_PRESETS: Record<Display['kind'], string[]> = {
  ftin: ['1/2', '1/4', '1/8', '1/16', '1/32', '1/64'],
  frac: ['1/2', '1/4', '1/8', '1/16', '1/32', '1/64'],
  dec: ['10', '5', '1', '0.5', '0.25', '0.1', '0.01', '0.001', '0.0001'],
};

function stepLabel(step: string, d: Display): string {
  const unitText = d.kind === 'dec' ? (d.label ? ' ' + d.label : '') : '"';
  return step + unitText;
}

function UnitRow({ pref, index, group }: { pref: UnitPref; index: number; group: UnitPref[] }) {
  const d = display(pref.id);
  const [custom, setCustom] = useState(false);
  const presets = STEP_PRESETS[d.kind];
  const options = presets.includes(pref.step) ? presets : [pref.step, ...presets];
  const change = (patch: Partial<UnitPref>) => {
    updateSettings({ units: settings.value.units.map((u) => (u.id === pref.id ? { ...u, ...patch } : u)) });
  };
  const move = (dir: -1 | 1) => {
    const other = group[index + dir];
    if (!other) return;
    const all = settings.value.units.slice();
    const a = all.findIndex((u) => u.id === pref.id);
    const b = all.findIndex((u) => u.id === other.id);
    [all[a], all[b]] = [all[b], all[a]];
    updateSettings({ units: all });
  };
  return (
    <li class={'unit-row' + (pref.on ? '' : ' off')}>
      <label class="unit-check">
        <input type="checkbox" checked={pref.on} onChange={(e) => change({ on: e.currentTarget.checked })} />
        <span class="unit-name">{d.name}<small>{d.kind === 'ftin' ? `5' 6 1/2"` : d.kind === 'frac' ? `66 1/2"` : d.label || '12.5'}</small></span>
      </label>
      <span class="unit-step">
        {custom ? (
          <input class="text" type="text" inputMode="decimal" placeholder={d.kind === 'dec' ? '0.05' : '1/10'} aria-label={'Rounding step for ' + d.name}
            ref={(el) => el?.focus()}
            onBlur={(e) => {
              const v = e.currentTarget.value.trim();
              if (v && parseStep(v, d.kind)) change({ step: v });
              setCustom(false);
            }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.value = ''; e.currentTarget.blur(); } }} />
        ) : (
          <select aria-label={'Round ' + d.name + ' to'} value={pref.step}
            onChange={(e) => { if (e.currentTarget.value === '?') setCustom(true); else change({ step: e.currentTarget.value }); }}>
            {options.map((s) => <option key={s} value={s}>{stepLabel(s, d)}</option>)}
            <option value="?">Other…</option>
          </select>
        )}
      </span>
      <span class="unit-move">
        <button class="icon-btn" aria-label={'Move ' + d.name + ' up'} disabled={index === 0} onClick={() => move(-1)}><Icon name="up" size={18} /></button>
        <button class="icon-btn" aria-label={'Move ' + d.name + ' down'} disabled={index === group.length - 1} onClick={() => move(1)}><Icon name="down" size={18} /></button>
      </span>
    </li>
  );
}

function SelfTest() {
  const [report, setReport] = useState<SelfTestReport | null>(null);
  const [ms, setMs] = useState(0);
  const run = () => {
    const t0 = performance.now();
    const r = runSelfTest();
    setMs(Math.round(performance.now() - t0));
    setReport(r);
  };
  return (
    <div class="selftest">
      <button class="btn" onClick={run}><Icon name="check" size={18} />Check the maths on this device</button>
      {report && (report.failures.length === 0 ? (
        <p class="st-ok" role="status"><Icon name="check" size={18} /> All {report.total} hand-checked calculations came out exactly right ({ms} ms).</p>
      ) : (
        <div class="st-bad" role="alert">
          <p><Icon name="warn" size={18} /> {report.failures.length} of {report.total} checks failed. Don’t rely on this device until it is fixed.</p>
          <ul>{report.failures.slice(0, 12).map((f) => <li key={f.input}><code>{f.input}</code> — {f.why}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

const COPY_SAMPLE = `5' 6 1/2"`;

function SettingsSheet() {
  const s = settings.value;
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Settings>) => updateSettings(patch);
  const sample = calculate(COPY_SAMPLE, { ans: null, mem: null, vars: {} }).value!;
  const sampleRows = rowsFor(sample, null, null);
  const groups: [string, number][] = [['Lengths', 1], ['Areas', 2], ['Volumes', 3], ['Plain numbers', 0]];
  const sw = swState.value;

  return (
    <Sheet title="Settings">
      <section class="set">
        <h3>Appearance</h3>
        <Segmented label="Theme" value={s.theme} onChange={(theme) => set({ theme })}
          options={[['system', 'Match device'], ['light', 'Light'], ['dark', 'Dark']]} />
        <Toggle checked={s.showRuler} onChange={(showRuler) => set({ showRuler })}>Show the answer on a tape measure</Toggle>
      </section>

      <section class="set">
        <h3>Answers</h3>
        <Toggle checked={s.answerInTyped} onChange={(answerInTyped) => set({ answerInTyped })}>
          Answer in the unit I typed first
          <small>Off: always lead with the first unit in the list below. “to mm” always wins.</small>
        </Toggle>
        <div class="set-row">
          <span>Round</span>
          <Segmented<RoundMode> label="Rounding direction" value={s.roundMode} onChange={(roundMode) => set({ roundMode })}
            options={[['nearest', 'Nearest'], ['up', 'Up'], ['down', 'Down']]} />
        </div>
        <p class="hint">Rounding only changes what is shown and copied. The value itself stays exact, and a rounded answer is marked ≈.</p>
        {groups.map(([title, dim]) => {
          const group = s.units.filter((u) => display(u.id).dim === dim);
          return (
            <div key={dim} class="unit-group">
              <h4>{title}<small>show · round to · order</small></h4>
              <ul class="unit-list">
                {group.map((u, i) => <UnitRow key={u.id} pref={u} index={i} group={group} />)}
              </ul>
            </div>
          );
        })}
      </section>

      <section class="set">
        <h3>Typing</h3>
        <div class="set-row">
          <span><code>12' - 6"</code> with spaces means</span>
          <Segmented label="A dash with spaces" value={s.spacedDash ? 'join' : 'minus'} onChange={(v) => set({ spacedDash: v === 'join' })}
            options={[['minus', 'Subtract'], ['join', 'One length']]} />
        </div>
        <p class="hint">
          <code>12'-6"</code> with no spaces is always one length. Choose “One length” if you paste dimensions from Revit,
          which writes <code>12' - 6"</code>. Either way, the underline under the input shows how it was read.
        </p>
      </section>

      <section class="set">
        <h3>Copying</h3>
        <div class="copy-opts" role="radiogroup" aria-label="Copy format">
          {([
            ['shown', 'As shown', 'Text with units, for notes, emails and CAD text'],
            ['number', 'Number only', 'Just the figure, for a spreadsheet cell'],
            ['cad', 'CAD', 'Architectural input for a CAD command line'],
          ] as [CopyFormat, string, string][]).map(([v, title, about]) => (
            <button key={v} role="radio" aria-checked={s.copyFormat === v} class={'copy-opt' + (s.copyFormat === v ? ' on' : '')}
              onClick={() => set({ copyFormat: v })}>
              <strong>{title}</strong>
              <span>{about}</span>
              <code>{sampleRows.slice(0, 3).map((r) => copyText(r.f, v)).join('   ')}</code>
            </button>
          ))}
        </div>
        <p class="hint">Click any answer to copy it. Hold Shift while clicking to copy the bare number whatever the setting.</p>
      </section>

      <section class="set">
        <h3>Keypad</h3>
        <div class="set-row">
          <span>On-screen keypad</span>
          <Segmented label="On-screen keypad" value={s.keypad} onChange={(keypad) => set({ keypad })}
            options={[['auto', 'Touch only'], ['on', 'Always'], ['off', 'Never']]} />
        </div>
        <div class="set-row">
          <span>Fraction keys</span>
          <Segmented label="Fraction keys" value={s.fractionKeys} onChange={(fractionKeys) => set({ fractionKeys })}
            options={[['both', '8ths + 16ths'], ['eighths', '8ths'], ['none', 'None']]} />
        </div>
        <Toggle checked={s.deviceKeyboard} onChange={(deviceKeyboard) => set({ deviceKeyboard })}>
          Let the phone’s keyboard open
          <small>Off: tapping the calculation shows a cursor but never the device keyboard.</small>
        </Toggle>
        <Toggle checked={s.haptics} onChange={(haptics) => set({ haptics })}>Vibrate on key presses (where supported)</Toggle>
      </section>

      <section class="set">
        <h3>Your data</h3>
        <p class="hint">
          The tape, saved values and settings are kept in this browser only. Nothing is sent anywhere.
          {storageFailed.value && <strong class="warn"> This browser is refusing to store data, so nothing will be remembered after you close Cubit.</strong>}
        </p>
        <div class="btn-row">
          <button class="btn" onClick={backup}><Icon name="download" size={18} />Back up to a file</button>
          <button class="btn" onClick={() => fileRef.current?.click()}><Icon name="upload" size={18} />Restore from a file</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (f) openOverlay({
                kind: 'confirm', title: 'Restore this backup?', yes: 'Restore',
                body: 'The tape, saved values and settings in the backup will replace what is here now.',
                run: () => { void restore(f); },
              });
            }} />
          <button class="btn danger" onClick={() => openOverlay({
            kind: 'confirm', title: 'Erase everything?', yes: 'Erase',
            body: 'This clears the tape, saved values, memory and settings on this device.',
            run: eraseEverything,
          })}><Icon name="trash" size={18} />Erase everything</button>
        </div>
        <button class="btn" onClick={() => set({ ...defaultSettings(), theme: s.theme })}>Reset settings to defaults</button>
      </section>

      <section class="set">
        <h3>Trust</h3>
        <p class="hint">
          Cubit never uses floating-point arithmetic. Every value is an exact fraction and 1 inch is exactly 25.4 mm,
          so 1/3 of 10′ is exactly 3′ 4″. You can prove it on this device:
        </p>
        <SelfTest />
      </section>

      <section class="set">
        <h3>About</h3>
        <p class="hint">
          Cubit {__APP_VERSION__} ·{' '}
          {sw === 'offline' ? 'Ready to work offline.'
            : sw === 'update' ? 'An update is ready.'
            : sw === 'installing' ? 'Saving for offline use…'
            : 'Offline use starts once the app is installed from the web.'}
        </p>
        <div class="btn-row">
          {sw === 'update'
            ? <button class="btn primary" onClick={applyUpdate}>Update now</button>
            : sw === 'offline' && <button class="btn" onClick={checkForUpdate}>Check for an update</button>}
        </div>
        <p class="hint">Install it from your browser menu (“Add to Home Screen” or “Install app”) to use it like any other app.</p>
      </section>
    </Sheet>
  );
}

// ── Help ─────────────────────────────────────────────────────────────────

interface Example {
  text: string;
  about?: string;
}
const HELP: { title: string; intro?: string; items: Example[] }[] = [
  {
    title: 'Lengths, the way you write them',
    intro: 'Feet and inches can be written with marks or words, tight or spaced. A plain number after feet is inches.',
    items: [
      { text: `5'6 1/2"`, about: 'feet, inches and a fraction' },
      { text: `5'-6 1/2"`, about: 'the dash is part of the length' },
      { text: `5' 6-1/2"`, about: 'as written for CAD' },
      { text: `5 ft 6.5 in`, about: 'words and decimals' },
      { text: `5'3 + 2'`, about: '5′3 means 5′ 3″' },
      { text: `2" 5/8`, about: 'fraction after the inch mark' },
      { text: `66"`, about: 'inches only' },
    ],
  },
  {
    title: 'Subtracting',
    intro: 'A dash tight between feet and inches joins them. Put spaces around it (or use the − key) to subtract.',
    items: [
      { text: `4'-2"`, about: 'one length: 4′ 2″' },
      { text: `4' - 2"`, about: 'take 2″ off 4′' },
    ],
  },
  {
    title: 'Metric and mixed units',
    intro: 'Mix freely. A number with no unit takes the unit of the rest of the sum, and Cubit tells you it did.',
    items: [
      { text: `1.2m + 300mm` },
      { text: `8' + 450mm`, about: 'imperial plus metric' },
      { text: `1m + 1`, about: 'the 1 is read as 1 m' },
      { text: `5'6" + 3`, about: 'refused: feet or inches?' },
    ],
  },
  {
    title: 'Areas and volumes',
    items: [
      { text: `12' x 14'`, about: 'x, × or * all multiply' },
      { text: `12' x 14' x 4" to yd3`, about: 'a slab, in cubic yards' },
      { text: `24 sq ft + 3.5 m2`, about: 'sq ft, sf, ft2, m2 …' },
      { text: `π x 6"^2 x 8'`, about: 'a 12″ round column' },
    ],
  },
  {
    title: 'Waste and percentages',
    items: [
      { text: `16 yd3 + 10%`, about: 'add 10% waste' },
      { text: `148 sq ft - 5%` },
      { text: `15% x 2400mm` },
    ],
  },
  {
    title: 'Converting',
    intro: 'End with “to” and a unit. The other units you keep are always listed underneath.',
    items: [
      { text: `5'6" to mm` },
      { text: `2440mm to ft-in` },
      { text: `3 m in ft` },
    ],
  },
  {
    title: 'Powers, roots and brackets',
    items: [
      { text: `sqrt(9'^2 + 12'^2)`, about: 'a diagonal: exactly 15′' },
      { text: `(3' + 4'6") x 2` },
      { text: `8' / 16"`, about: 'how many 16″ spaces in 8′' },
    ],
  },
  {
    title: 'Saved values, ans and notes',
    intro: 'Give a result a name and reuse it. The tape remembers what each saved value was when it was used.',
    items: [
      { text: `@wall = 8' 1 1/8"`, about: 'save as @wall' },
      { text: `ans x 2`, about: 'ans is the last answer' },
      { text: `12' x 9' # bedroom 2`, about: 'everything after # is a note' },
    ],
  },
];

const SHORTCUTS: [string, string][] = [
  ['Enter', 'Work it out and add it to the tape'],
  ['↑  ↓', 'Bring back earlier calculations'],
  ['Esc', 'Clear the input, or close what is open'],
  ['Ctrl C', 'Copy the answer (when no text is selected)'],
  ['Alt 1 … 9', 'Copy the 1st … 9th unit shown'],
  ['Ctrl S', 'Save the answer as a named value'],
  ['Alt M', 'Add to memory (Alt Shift M subtracts)'],
  ['Ctrl Z', 'Undo the last tape change (when the input is empty)'],
  ['Ctrl Shift ⌫', 'Clear the tape'],
  ['Ctrl E', 'Export the tape as CSV'],
  ['F1', 'This help'],
  ['Ctrl ,', 'Settings'],
];

function HelpExample({ ex }: { ex: Example }) {
  const c = calculate(ex.text, { ...env.value, ans: env.value.ans ?? { r: { n: 3048n, d: 1000n }, dim: 1, approx: false, fams: ['ft'] }, vars: { ...env.value.vars } });
  const row = c.value ? rowsFor(c.value, c.to, c.typed)[0] : null;
  return (
    <li>
      <button class="help-ex" onClick={() => { closeOverlay(); setTimeout(() => { setInput(ex.text); editor.api?.focus(); }, 60); }}
        title="Try this one">
        <code>{ex.text}</code>
        <span class="help-out">
          {row ? <Value f={row.f} /> : c.error ? <span class="error">{c.error.message}</span> : c.read.length ? <ReadBack parts={c.read} /> : null}
        </span>
        {ex.about && <span class="help-about">{ex.about}</span>}
      </button>
    </li>
  );
}

function HelpSheet() {
  return (
    <Sheet title="How to type it">
      <p class="help-lead">
        Type lengths the way they’re written on the drawing. Cubit shows how it read them under the input:
        an underline joins everything that is <em>one length</em>, and operators stand apart. Tap any example to try it.
      </p>
      {HELP.map((sec) => (
        <section key={sec.title} class="help-sec">
          <h3>{sec.title}</h3>
          {sec.intro && <p>{sec.intro}</p>}
          <ul class="help-list">{sec.items.map((ex) => <HelpExample key={ex.text} ex={ex} />)}</ul>
        </section>
      ))}
      <section class="help-sec">
        <h3>Exact, or rounded?</h3>
        <p>
          Cubit works in exact fractions, never decimals that drift. <strong>=</strong> means the number shown is exactly the answer.
          <strong> ≈</strong> means it was rounded to fit the unit (say, the nearest <Frac n="1" d="16" />″), and the line under it says by how much.
          Choose the rounding for each unit in Settings, and whether to round to the nearest, up or down.
        </p>
      </section>
      <section class="help-sec">
        <h3>Copying into Excel and CAD</h3>
        <p>
          Tap or click any answer to copy it. In Settings choose what gets copied: the text as shown (<code>5' 6 1/2"</code>),
          the bare number (<code>66.5</code>) or CAD input (<code>5'6-1/2"</code>). The tape can be copied whole for pasting into
          spreadsheet cells, or exported as a CSV file.
        </p>
      </section>
      <section class="help-sec">
        <h3>Keyboard</h3>
        <table class="keys-table">
          <tbody>
            {SHORTCUTS.map(([k, what]) => <tr key={k}><th><kbd>{k}</kbd></th><td>{what}</td></tr>)}
          </tbody>
        </table>
        <p>Just start typing: the calculation always has the keyboard. On a Mac use ⌘ for Ctrl and ⌥ for Alt.</p>
      </section>
    </Sheet>
  );
}

// ── Host ─────────────────────────────────────────────────────────────────

export function Overlays() {
  return (
    <>
      {overlays.value.map((o, i) => {
        switch (o.kind) {
          case 'tape': return <Sheet key={i} title="Tape" tools={<TapeTools />}><TapeList inSheet /></Sheet>;
          case 'values': return <Sheet key={i} title="Saved values"><ValuesPanel onUse={closeOverlay} /></Sheet>;
          case 'settings': return <SettingsSheet key={i} />;
          case 'help': return <HelpSheet key={i} />;
          case 'convert': return <ConvertSheet key={i} />;
          case 'save': return <SaveSheet key={i} entryId={o.entryId} />;
          case 'confirm': return <ConfirmSheet key={i} o={o} />;
        }
      })}
    </>
  );
}

export const ALL_DISPLAY_IDS: DisplayId[] = DISPLAYS.map((d) => d.id);
