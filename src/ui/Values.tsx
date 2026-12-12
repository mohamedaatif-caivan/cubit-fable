// Saved values (@A, @wall …) and the memory.

import { useState } from 'preact/hooks';
import { isDisplayId, unpack, type DisplayId, type PackedQuantity } from '../engine';
import { formatAs, mem, primaryFor, shown, values, type SavedValue } from '../state';
import { deleteValue, editor, memoryAdd, memoryClear, openOverlay, renameValue } from '../actions';
import { Icon, Value } from './parts';

const hint = (p: PackedQuantity): DisplayId | null => (p.disp && isDisplayId(p.disp) ? p.disp : null);

function insertRef(text: string, after: () => void) {
  const api = editor.api;
  if (!api) return;
  const before = api.before();
  api.insert((/[A-Za-z0-9_²³]$/.test(before) && !/\d$/.test(before) ? ' ' : '') + text);
  after();
}

function ValueRow({ v, onUse }: { v: SavedValue; onUse: () => void }) {
  const [renaming, setRenaming] = useState(false);
  const q = unpack(v.value);
  const row = formatAs(q, primaryFor(q, hint(v.value), null));
  if (renaming) {
    return (
      <li class="val editing">
        <form onSubmit={(e) => {
          e.preventDefault();
          const name = (new FormData(e.currentTarget).get('name') as string).trim().replace(/^@/, '');
          if (renameValue(v.name, name)) setRenaming(false);
        }}>
          <span class="at">@</span>
          <input class="text" name="name" defaultValue={v.name} maxLength={24} autocapitalize="off" autocomplete="off"
            spellcheck={false} aria-label="New name" ref={(el) => el?.select()}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setRenaming(false); } }} />
          <button class="btn primary" type="submit">Rename</button>
        </form>
      </li>
    );
  }
  return (
    <li class="val">
      <button class="val-main" onClick={() => insertRef('@' + v.name, onUse)} title={'Use @' + v.name + ' in the calculation'}>
        <span class="name">@{v.name}</span>
        <Value f={row.f} mark={false} />
        {v.src && <span class="val-src">{v.src}</span>}
      </button>
      <button class="icon-btn" aria-label={'Rename @' + v.name} onClick={() => setRenaming(true)}><Icon name="edit" size={18} /></button>
      <button class="icon-btn" aria-label={'Delete @' + v.name} onClick={() => deleteValue(v.name)}><Icon name="trash" size={18} /></button>
    </li>
  );
}

export function ValuesPanel({ onUse }: { onUse: () => void }) {
  const list = values.value;
  const m = mem.value ? unpack(mem.value) : null;
  const memRow = m && mem.value ? formatAs(m, primaryFor(m, hint(mem.value), null)) : null;
  const has = shown.value !== null;
  return (
    <div class="values">
      <div class="values-head">
        <h3>Saved values</h3>
        <button class="btn" disabled={!has} onClick={() => openOverlay({ kind: 'save', entryId: null })}>
          <Icon name="plus" size={18} />Save answer
        </button>
      </div>
      {list.length === 0 ? (
        <div class="blank small">
          <p>Save an answer under a name, then use it in later sums, like <code>@A x 2</code>.</p>
          <p>From the keyboard: <code>@wall = 8' 1 1/8"</code></p>
        </div>
      ) : (
        <ul class="val-list">
          {list.map((v) => <ValueRow key={v.name} v={v} onUse={onUse} />)}
        </ul>
      )}

      <div class="values-head">
        <h3>Memory</h3>
      </div>
      <div class="memory">
        <button class="val-main" disabled={!memRow} onClick={() => insertRef('mem', onUse)} title="Use mem in the calculation">
          <span class="name">mem</span>
          {memRow ? <Value f={memRow.f} mark={false} /> : <span class="muted">empty</span>}
        </button>
        <div class="mem-keys">
          <button class="btn" disabled={!has} onClick={() => memoryAdd(1)} title="Add the answer to memory (Alt+M)">M+</button>
          <button class="btn" disabled={!has} onClick={() => memoryAdd(-1)} title="Subtract the answer from memory (Alt+Shift+M)">M−</button>
          <button class="btn" disabled={!memRow} onClick={memoryClear}>MC</button>
        </div>
      </div>
      <div class="blank small"><p><code>ans</code> is always the last answer on the tape.</p></div>
    </div>
  );
}
