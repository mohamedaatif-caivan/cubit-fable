// A short piece of tape measure showing where the answer falls between the
// marks. Drawing only: positions here are ordinary screen numbers, the exact
// value never leaves the engine.

import { useEffect, useRef, useState } from 'preact/hooks';
import { display, div, toDecimal, unit, type Quantity, type Rat } from '../engine';
import type { Row } from '../state';

const num = (r: Rat): number => parseFloat(toDecimal(r, 8));

export function Ruler({ q, lead }: { q: Quantity; lead: Row }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const d = display(lead.id);
  const metric = d.unit === 'mm' || d.unit === 'cm' || d.unit === 'm';
  const H = 54;
  let body = null;

  if (w > 0 && q.dim === 1 && q.r.n >= 0n) {
    // Work in the ruler's small unit: sixteenths of an inch, or millimetres.
    const smallPerUnit = metric ? 1 : 16;
    const base = unit(metric ? 'mm' : 'in').factor;
    const exact = num(div(q.r, base));
    const leadFactor = d.unit ? unit(d.unit).factor : base;
    const shown = (num(lead.f.shown) * num(leadFactor)) / num(base);
    if (exact < 4e6) {
      const pxPerUnit = metric ? Math.min(7, Math.max(4.6, w / 64)) : Math.min(132, Math.max(84, w / 3.3));
      const span = w / pxPerUnit;
      const start = Math.max(0, exact - span * 0.5);
      const x = (v: number) => (v - start) * pxPerUnit;
      const first = Math.ceil(start * smallPerUnit - 1e-9);
      const last = Math.floor((start + span) * smallPerUnit + 1e-9);
      const ticks = [];
      const labels = [];
      // Long numbers would run into each other: label every 2nd, 5th … mark.
      const majorPx = pxPerUnit * (metric ? 10 : 1);
      const widest = String(Math.round(metric ? (start + span) * (d.unit === 'cm' ? 0.1 : 1) : start + span)).length * 9 + 14;
      const every = [1, 2, 5, 10, 20, 50, 100].find((n) => n * majorPx >= widest) ?? 100;
      for (let k = first; k <= last; k += 1) {
        const px = x(k / smallPerUnit);
        let h: number;
        let major = false;
        if (metric) {
          major = k % 10 === 0;
          h = major ? 24 : k % 5 === 0 ? 16 : 9;
        } else {
          major = k % 16 === 0;
          h = major ? 26 : k % 8 === 0 ? 20 : k % 4 === 0 ? 15 : k % 2 === 0 ? 11 : 7;
        }
        ticks.push(<line key={'t' + k} x1={px} x2={px} y1={0} y2={h} stroke-width={major ? 1.8 : 1.1} />);
        const index = Math.round(k / (metric ? 10 : 16));
        if (major && (index % every === 0 || (!metric && index > 0 && index % 12 === 0 && every === 1))) {
          const inches = k / 16;
          const isFoot = !metric && inches > 0 && inches % 12 === 0;
          const text = metric ? String(d.unit === 'cm' ? k / 10 : k) : String(inches);
          labels.push(
            <text key={'l' + k} x={px + 4} y={41} class="rl-num">{text}</text>,
          );
          if (isFoot) {
            const tw = String(inches / 12).length * 7 + 13;
            labels.push(
              <g key={'f' + k}>
                <rect x={px - tw - 3} y={29} width={tw} height={15} rx={3} class="rl-foot" />
                <text x={px - tw / 2 - 3} y={40.5} class="rl-foot-t" text-anchor="middle">{inches / 12}F</text>
              </g>,
            );
          }
        }
      }
      const ex = x(exact);
      const sx = x(shown);
      const rounded = !lead.f.exact && Math.abs(sx - ex) > 0.4;
      body = (
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img"
          aria-label={'Tape measure showing ' + lead.f.plain}>
          <rect width={w} height={H} class="rl-body" />
          {start === 0 && <rect x={0} y={0} width={3} height={H} class="rl-hook" />}
          <g class="rl-ticks">{ticks}</g>
          {labels}
          {rounded && <line x1={sx} x2={sx} y1={0} y2={H} class="rl-shown" />}
          <line x1={ex} x2={ex} y1={0} y2={H} class="rl-mark" />
          <path d={`M${ex - 6} ${H} L${ex + 6} ${H} L${ex} ${H - 9} Z`} class="rl-arrow" />
        </svg>
      );
    }
  }
  return <div class="ruler" ref={box}>{body}</div>;
}
