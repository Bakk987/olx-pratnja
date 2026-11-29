import { km } from '../lib/format.js';

/** Jednostavan stepenasti grafikon historije cijene (SVG, bez biblioteka). */
export default function PriceChart({ history = [], target }) {
  const points = history.filter((p) => p.price > 0);
  if (points.length < 2) {
    return <p className="muted small">Grafikon će se pojaviti nakon prve promjene cijene.</p>;
  }
  const W = 640;
  const H = 220;
  const P = { l: 64, r: 16, t: 16, b: 28 };
  const now = Date.now();
  const series = [...points, { price: points.at(-1).price, at: now }];
  const t0 = series[0].at;
  const t1 = Math.max(now, t0 + 1);
  const prices = series.map((p) => p.price).concat(target ? [Number(target)] : []);
  let lo = Math.min(...prices);
  let hi = Math.max(...prices);
  const pad = (hi - lo) * 0.15 || hi * 0.05 || 1;
  lo -= pad;
  hi += pad;
  const x = (t) => P.l + ((t - t0) / (t1 - t0)) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);

  let d = `M${x(series[0].at)},${y(series[0].price)}`;
  for (let i = 1; i < series.length; i++) d += ` H${x(series[i].at)} V${y(series[i].price)}`;

  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const fmtDate = (t) => new Date(t).toLocaleDateString('bs-BA', { day: 'numeric', month: 'short' });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Historija cijene">
      {ticks.map((v, i) => (
        <g key={i}>
          <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} className="grid" />
          <text x={P.l - 8} y={y(v) + 4} textAnchor="end" className="axis">
            {km(Math.round(v))}
          </text>
        </g>
      ))}
      {target && (
        <g>
          <line x1={P.l} x2={W - P.r} y1={y(target)} y2={y(target)} className="target" />
          <text x={W - P.r} y={y(target) - 6} textAnchor="end" className="axis target-label">
            cilj {km(target)}
          </text>
        </g>
      )}
      <path d={d} className="line" />
      {points.map((p, i) => (
        <circle key={i} cx={x(p.at)} cy={y(p.price)} r="4" className="dot">
          <title>
            {km(p.price)} — {new Date(p.at).toLocaleString('bs-BA')}
          </title>
        </circle>
      ))}
      <text x={P.l} y={H - 8} className="axis">
        {fmtDate(t0)}
      </text>
      <text x={W - P.r} y={H - 8} textAnchor="end" className="axis">
        danas
      </text>
    </svg>
  );
}
