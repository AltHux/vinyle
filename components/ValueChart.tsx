'use client';

import { useEffect, useId, useRef, useState } from 'react';

type Point = { day: string; total: number; low: number; high: number };

const PAD = { top: 16, right: 16, bottom: 28, left: 64 };

const zl = (grosze: number, short = false) =>
  new Intl.NumberFormat('pl-PL', {
    style: 'currency',
    currency: 'PLN',
    maximumFractionDigits: short ? 0 : 2,
    notation: short && grosze >= 1_000_000_00 ? 'compact' : 'standard',
  }).format(grosze / 100);

const dayLabel = (d: string, long = false) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('pl-PL', long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' });

/** „Ładne” wartości osi Y: 1, 2 lub 5 razy potęga dziesięciu. */
function niceTicks(max: number, count = 4) {
  if (max <= 0) return [0];
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  const ticks = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(v);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

/** Wartość kolekcji w czasie: linia szacunku i pasmo przedziału (najniższa–najwyższa cena). */
export function ValueChart({ points }: { points: Point[] }) {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  // Rysujemy w prawdziwych pikselach kontenera, żeby napisy na osiach miały stały rozmiar na telefonie i na komputerze
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 500 ? 200 : 260;

  const t0 = new Date(`${points[0].day}T12:00:00`).getTime();
  const t1 = new Date(`${points[points.length - 1].day}T12:00:00`).getTime();
  const span = Math.max(t1 - t0, 1);
  const ticks = niceTicks(Math.max(...points.map((p) => p.high), 1));
  const yMax = ticks[ticks.length - 1] || 1;
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (d: string) => PAD.left + ((new Date(`${d}T12:00:00`).getTime() - t0) / span) * iw;
  const y = (v: number) => PAD.top + ih - (v / yMax) * ih;

  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.total).toFixed(1)}`).join('');
  const band =
    points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.high).toFixed(1)}`).join('') +
    [...points].reverse().map((p) => `L${x(p.day).toFixed(1)},${y(p.low).toFixed(1)}`).join('') +
    'Z';
  const area = `${line}L${x(points[points.length - 1].day).toFixed(1)},${y(0)}L${x(points[0].day).toFixed(1)},${y(0)}Z`;

  // Etykiety dat: pierwsza, ostatnia i kilka pośrednich, bez nachodzenia na siebie
  const step = Math.max(1, Math.ceil(points.length / (W < 500 ? 3 : 6)));
  const xLabels = points.filter((_, i) => i === 0 || i === points.length - 1 || (i % step === 0 && points.length - 1 - i >= step / 2));

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(points[i].day) - px) < Math.abs(x(points[best].day) - px)) best = i;
    setHover(best);
  }

  const h = hover != null ? points[hover] : null;
  const hx = h ? x(h.day) : 0;

  return (
    <div className="value-chart" ref={box}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={`Wartość kolekcji od ${dayLabel(points[0].day, true)} (${zl(points[0].total)}) do ${dayLabel(points[points.length - 1].day, true)} (${zl(points[points.length - 1].total)})`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity=".35" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`line-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="var(--accent-2)" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PAD.left - 8} y={y(t)} className="axis" textAnchor="end" dominantBaseline="middle">{zl(t, true)}</text>
          </g>
        ))}
        {xLabels.map((p) => (
          <text key={p.day} x={x(p.day)} y={H - 8} className="axis" textAnchor={p === points[0] ? 'start' : p === points[points.length - 1] ? 'end' : 'middle'}>
            {dayLabel(p.day)}
          </text>
        ))}
        <path d={area} fill={`url(#area-${id})`} />
        <path d={band} className="band" />
        <path d={line} fill="none" stroke={`url(#line-${id})`} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.length <= 31 && points.map((p) => <circle key={p.day} cx={x(p.day)} cy={y(p.total)} r="3" className="dot" />)}
        {h && (
          <g pointerEvents="none">
            <line x1={hx} x2={hx} y1={PAD.top} y2={PAD.top + ih} className="crosshair" />
            <circle cx={hx} cy={y(h.total)} r="5.5" className="dot-active" />
          </g>
        )}
      </svg>
      {h && (
        <div className="chart-tip" style={{ left: `${Math.min(85, Math.max(15, (hx / W) * 100))}%` }} role="status">
          <b>{zl(h.total)}</b>
          <span>{dayLabel(h.day, true)}</span>
          {h.low !== h.high && <span className="muted">przedział {zl(h.low, true)} – {zl(h.high, true)}</span>}
        </div>
      )}
    </div>
  );
}
