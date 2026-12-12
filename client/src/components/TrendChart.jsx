import { useEffect, useMemo, useRef, useState } from 'react';

const HEIGHT = 240;
const PAD = { top: 16, right: 14, bottom: 28, left: 52 };

/** Rounds the top of the axis up to a "nice" number (1, 2, 5 x 10^k). */
function niceMax(v) {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

const compact = (v) =>
  new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(Number(v) || 0);

const shortDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/**
 * Responsive line + area chart drawn in SVG (no chart library needed).
 * points: [{ date: 'YYYY-MM-DD', value: number }]
 * Hover (or touch) a point to see its exact value.
 */
export default function TrendChart({ points, format = compact, tone = 'up' }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState(null);

  // Keep the drawing exactly as wide as its container so text stays readable on phones.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const update = () => setWidth(Math.max(240, Math.floor(el.clientWidth)));
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    const n = points.length;
    const iw = width - PAD.left - PAD.right;
    const ih = HEIGHT - PAD.top - PAD.bottom;
    const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
    const x = (i) => PAD.left + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));
    const y = (v) => PAD.top + ih - (v / max) * ih;
    const coords = points.map((p, i) => [x(i), y(p.value)]);
    const line = coords.map(([cx, cy], i) => `${i === 0 ? 'M' : 'L'}${cx.toFixed(1)},${cy.toFixed(1)}`).join(' ');
    const base = PAD.top + ih;
    const area = n
      ? `${line} L${coords[n - 1][0].toFixed(1)},${base} L${coords[0][0].toFixed(1)},${base} Z`
      : '';
    const ticks = [0, 1, 2, 3, 4].map((t) => ({ v: (max / 4) * t, y: y((max / 4) * t) }));
    const labelCount = width < 420 ? 3 : 5;
    const labelIdx = [...new Set(Array.from({ length: labelCount }, (_, k) => Math.round((k * (n - 1)) / (labelCount - 1))))];
    return { n, iw, ih, coords, line, area, ticks, labelIdx, base };
  }, [points, width]);

  const color = tone === 'down' ? '#fb7185' : '#34d399';
  const gradId = `trend-grad-${tone}`;

  function locate(clientX) {
    const rect = wrapRef.current.getBoundingClientRect();
    const px = clientX - rect.left;
    if (geo.n === 0) return;
    const ratio = (px - PAD.left) / geo.iw;
    const idx = Math.min(geo.n - 1, Math.max(0, Math.round(ratio * (geo.n - 1))));
    setHover(idx);
  }

  if (points.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-500">No sales data yet.</p>;
  }

  const hp = hover != null ? points[hover] : null;
  const hc = hover != null ? geo.coords[hover] : null;
  const tipLeft = hc ? Math.min(Math.max(hc[0], 70), width - 70) : 0;

  return (
    <div ref={wrapRef} className="relative w-full select-none">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label="Sales trend chart"
        onMouseMove={(e) => locate(e.clientX)}
        onMouseLeave={() => setHover(null)}
        onTouchStart={(e) => locate(e.touches[0].clientX)}
        onTouchMove={(e) => locate(e.touches[0].clientX)}
        onTouchEnd={() => setHover(null)}
        className="block touch-pan-y"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {geo.ticks.map((t) => (
          <g key={t.v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={t.y} y2={t.y} stroke="#1e2547" strokeWidth="1" />
            <text x={PAD.left - 8} y={t.y + 4} textAnchor="end" fontSize="11" fill="#7581aa">
              {format(t.v)}
            </text>
          </g>
        ))}

        {geo.labelIdx.map((i) => (
          <text
            key={i}
            x={geo.coords[i][0]}
            y={HEIGHT - 8}
            textAnchor={i === 0 ? 'start' : i === geo.n - 1 ? 'end' : 'middle'}
            fontSize="11"
            fill="#7581aa"
          >
            {shortDate(points[i].date)}
          </text>
        ))}

        <path d={geo.area} fill={`url(#${gradId})`} />
        <path d={geo.line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

        {hc && (
          <g>
            <line x1={hc[0]} x2={hc[0]} y1={PAD.top} y2={geo.base} stroke="#4a5580" strokeDasharray="4 4" />
            <circle cx={hc[0]} cy={hc[1]} r="5" fill={color} stroke="#080b1d" strokeWidth="2" />
          </g>
        )}
        {!hc && geo.n > 0 && (
          <circle cx={geo.coords[geo.n - 1][0]} cy={geo.coords[geo.n - 1][1]} r="4" fill={color} stroke="#080b1d" strokeWidth="2" />
        )}
      </svg>

      {hp && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-1.5 text-xs shadow-soft"
          style={{ left: tipLeft }}
        >
          <div className="text-slate-400">{shortDate(hp.date)}</div>
          <div className="font-bold text-white">{format(hp.value)}</div>
        </div>
      )}
    </div>
  );
}
