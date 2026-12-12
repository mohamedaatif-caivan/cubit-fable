// The answer: the leading unit large, then every other unit the user keeps.
// Every value is a button that copies itself.

import { abs, display, toSignificant } from '../engine';
import { rows, settings, shown, stale, tape, type Row } from '../state';
import { copyFormatted, openOverlay } from '../actions';
import { Icon, Value, Frac } from './parts';
import { Ruler } from './Ruler';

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

/** Under a rounded answer: what it was rounded to, and by how much. Nothing when exact. */
function Status({ row }: { row: Row }) {
  if (row.f.exact) return null;
  const mode = settings.value.roundMode;
  const d = display(row.id);
  if (row.f.delta.n === 0n) return <span class="status">Approximate</span>;
  const off = toSignificant(abs(row.f.delta), 2);
  const unitText = d.kind === 'dec' ? (d.label ? ' ' + d.label : '') : '″';
  return (
    <span class="status">
      Rounded {mode === 'nearest' ? 'to' : mode + ' to'} <StepText row={row} />
      <span class="off"> · {off}{unitText} {row.f.delta.n > 0n ? 'over' : 'under'}</span>
    </span>
  );
}

function copyRow(row: Row, e: MouseEvent) {
  copyFormatted(row.f, e.shiftKey ? 'number' : undefined);
}

export function Answer() {
  const s = shown.value;
  const list = rows.value;

  if (!s || list.length === 0) return <section class="answer empty" aria-label="Answer" />;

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
        <button class="icon-btn save-btn" aria-label="Save value" title="Save value (Ctrl+S)"
          onClick={() => openOverlay({ kind: 'save', entryId: fromTape ? tape.value[0]?.id ?? null : null })}>
          <Icon name="save" />
        </button>
      </div>
      {!lead.f.exact && <div class="statusline"><Status row={lead} /></div>}
      {showRuler && <Ruler q={s.value} lead={lead} />}
      {rest.length > 0 && (
        <ul class="rows">
          {rest.map((row, i) => (
            <li key={row.id}>
              <button class="row" onClick={(e) => copyRow(row, e)} title={`Copy (Alt+${i + 2})`}>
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
