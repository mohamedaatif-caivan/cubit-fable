// The answer: the leading unit large, then every other unit the user keeps.
// Every value is a button that copies itself.

import { abs, display, toSignificant, type DisplayId } from '../engine';
import { calc, rows, settings, shown, stale, tape, type Row } from '../state';
import { copyFormatted, openOverlay, setInput } from '../actions';
import { Icon, Value, Frac } from './parts';
import { Ruler } from './Ruler';

const EXAMPLES: { text: string; label: string }[] = [
  { text: `5' 6 1/2" + 3'-2 3/4"`, label: 'Add two lengths' },
  { text: `12' x 14'`, label: 'Area of a room' },
  { text: `16 yd3 + 10%`, label: 'Concrete plus waste' },
  { text: `1.2m + 300mm to ft-in`, label: 'Metric to tape' },
];

function StepText({ row }: { row: Row }) {
  const d = display(row.id);
  const m = /^(\d+)\/(\d+)$/.exec(row.stepText);
  const unitText = d.kind === 'dec' ? (d.label ? ' ' + d.label : '') : '″';
  return (
    <span class="step">
      {m ? <Frac n={m[1]} d={m[2]} /> : row.stepText}
      {unitText}
    </span>
  );
}

/** One line under the answer: is it exact, and if not, how far off. */
function Status({ row, approxSource }: { row: Row; approxSource: boolean }) {
  const mode = settings.value.roundMode;
  if (row.f.exact) return <span class="status exact"><Icon name="check" size={14} /> Exact</span>;
  const d = display(row.id);
  if (row.f.delta.n === 0n && approxSource) {
    return <span class="status">≈ Uses π or a root, worked to 40 digits</span>;
  }
  const off = toSignificant(abs(row.f.delta), 2);
  const unitText = d.kind === 'dec' ? (d.label ? ' ' + d.label : '') : '″';
  const over = row.f.delta.n > 0n;
  return (
    <span class="status">
      ≈ Rounded {mode === 'nearest' ? 'to' : mode} <StepText row={row} />
      <span class="off"> · shown is {off}{unitText} {over ? 'over' : 'under'}</span>
    </span>
  );
}

function copyRow(row: Row, e: MouseEvent) {
  copyFormatted(row.f, e.shiftKey ? 'number' : undefined);
}

export function unitName(id: DisplayId): string {
  const d = display(id);
  return d.kind === 'ftin' ? 'ft-in' : d.kind === 'frac' ? 'in' : d.label;
}

export function Answer() {
  const s = shown.value;
  const list = rows.value;
  const c = calc.value;

  if (!s || list.length === 0) {
    return (
      <section class="answer empty" aria-label="Answer">
        <p class="lead-in">Try one:</p>
        <div class="examples">
          {EXAMPLES.map((ex) => (
            <button key={ex.text} class="example" onClick={() => setInput(ex.text)}>
              <code>{ex.text}</code>
              <span>{ex.label}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  const lead = list[0];
  const rest = list.slice(1);
  const isStale = stale.value;
  const fromTape = s.from === 'tape';
  const showRuler = settings.value.showRuler && s.value.dim === 1 && s.value.r.n >= 0n;

  return (
    <section class={'answer' + (isStale ? ' stale' : '') + (fromTape ? ' from-tape' : '')} aria-label="Answer">
      <div class="lead">
        <button class="lead-value" onClick={(e) => copyRow(lead, e)} title="Copy (Ctrl+C)">
          <Value f={lead.f} />
        </button>
        <button class="icon-btn save-btn" aria-label="Save as a named value" title="Save as a value (Ctrl+S)"
          onClick={() => openOverlay({ kind: 'save', entryId: fromTape ? tape.value[0]?.id ?? null : null })}>
          <Icon name="save" />
        </button>
      </div>
      <div class="statusline">
        <Status row={lead} approxSource={s.value.approx} />
        {c.assumptions.length > 0 && !isStale && <span class="status assume">· unit assumed for a bare number</span>}
        {fromTape && <span class="status">· last answer</span>}
      </div>
      {showRuler && <Ruler q={s.value} lead={lead} />}
      {rest.length > 0 && (
        <ul class="rows">
          {rest.map((row, i) => (
            <li key={row.id}>
              <button class="row" onClick={(e) => copyRow(row, e)} title={`Copy (Alt+${i + 2})`}>
                <span class="row-unit">{unitName(row.id)}</span>
                <Value f={row.f} />
                <span class="row-copy"><Icon name="copy" size={16} /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
