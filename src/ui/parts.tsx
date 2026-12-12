// Small pieces shared by the views: tape-style fractions, formatted values
// and the read-back of an expression.

import type { ComponentChildren } from 'preact';
import type { Formatted, FPart, RPart } from '../engine';

/** A fraction drawn the way it is written on a drawing: small 1 over small 2. */
export function Frac({ n, d }: { n: string; d: string }) {
  return (
    <span class="frac">
      <span class="fn">{n}</span>
      <span class="fb">⁄</span>
      <span class="fd">{d}</span>
    </span>
  );
}

function fpart(p: FPart, i: number): ComponentChildren {
  switch (p.t) {
    case 'sign': return <span key={i} class="sign">−</span>;
    case 'num': return <span key={i} class="num">{p.v}</span>;
    case 'frac': return <Frac key={i} n={p.n} d={p.d} />;
    case 'unit': return <span key={i} class={p.tick ? 'tick' : 'unit'}>{p.v}</span>;
    case 'gap': return <span key={i} class="gap"> </span>;
  }
}

/** A formatted value. Screen readers get the plain text. */
export function Value({ f, mark = true }: { f: Formatted; mark?: boolean }) {
  return (
    <span class={'value' + (f.exact ? '' : ' rounded')}>
      {mark && <span class="eq" aria-hidden="true">{f.exact ? '=' : '≈'}</span>}
      <span class="sr">{(f.exact ? '' : 'about ') + f.plain}</span>
      <span aria-hidden="true">{f.parts.map(fpart)}</span>
    </span>
  );
}

export function ReadBack({ parts }: { parts: RPart[] }) {
  return (
    <span class="read">
      {parts.map((p, i) => {
        switch (p.t) {
          case 'num': return <span key={i} class="num">{p.v}</span>;
          case 'frac': return <Frac key={i} n={p.n} d={p.d} />;
          case 'unit': return <span key={i} class={(p.tick ? 'tick' : 'unit') + (p.ghost ? ' ghost' : '')}>{p.v}</span>;
          case 'op': return <span key={i} class="op">{p.v}</span>;
          case 'sup': return <sup key={i}>{p.v}</sup>;
          case 'fn': return <span key={i} class="op">{p.v}</span>;
          case 'name': return <span key={i} class="name">{p.v}</span>;
          case 'paren': return <span key={i} class="paren">{p.v}</span>;
          case 'gap': return <span key={i} class="gap"> </span>;
        }
      })}
    </span>
  );
}

type IconName =
  | 'tape' | 'bookmark' | 'help' | 'gear' | 'close' | 'copy' | 'back' | 'trash' | 'edit' | 'note' | 'undo'
  | 'download' | 'upload' | 'check' | 'up' | 'down' | 'left' | 'right' | 'save' | 'warn' | 'plus' | 'table';

const PATHS: Record<IconName, string> = {
  tape: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zm3 5h6M9 12h6M9 16h3',
  bookmark: 'M7 3h10v18l-5-4-5 4V3z',
  help: 'M9.2 9a3 3 0 1 1 4.4 2.6c-.9.6-1.6 1.2-1.6 2.4M12 17.5v.5M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.2-1.3L14.3 3h-4l-.4 2.4a7.5 7.5 0 0 0-2.2 1.3l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a7.5 7.5 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3z',
  close: 'M6 6l12 12M18 6L6 18',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  back: 'M20 6H9l-6 6 6 6h11zM16 9.5l-5 5M11 9.5l5 5',
  trash: 'M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4',
  note: 'M5 4h14v12l-4 4H5V4zm10 16v-4h4M8 9h8M8 13h5',
  undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2',
  download: 'M12 3v12M7 11l5 5 5-5M4 20h16',
  upload: 'M12 16V4M7 8l5-5 5 5M4 20h16',
  check: 'M4 12.5l5 5L20 6.5',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  save: 'M7 3h10v18l-5-4-5 4V3zm5 4v6m-3-3h6',
  warn: 'M12 4l9 16H3L12 4zm0 6v4m0 3v.5',
  plus: 'M12 5v14M5 12h14',
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
};

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The Cubit mark: a tape-yellow tile with rule marks and a C. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg class="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#FFC629" />
      <g stroke="#15171A" stroke-width="3.4" stroke-linecap="round">
        <path d="M12 8v14M22 8v8M32 8v11M42 8v8M52 8v14" />
      </g>
      <path d="M45 33.5a13.5 13.5 0 1 0 0 15" fill="none" stroke="#15171A" stroke-width="7" stroke-linecap="round" />
    </svg>
  );
}
