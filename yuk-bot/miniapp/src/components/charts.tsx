/**
 * Yengil SVG grafiklar (kutubxonasiz). Har birida bosish/surish bilan tooltip bor.
 * Ranglar: --s1 ko'k, --s2 to'q sariq, --s3 yashil-moviy, --s4 sariq (styles.css).
 */
import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';

export const C = { s1: 'var(--s1)', s2: 'var(--s2)', s3: 'var(--s3)', s4: 'var(--s4)', muted: '#9aa3b2' };

const fmt = (n: number) => (Math.abs(n) >= 10000 ? n.toLocaleString('ru-RU').replace(/ |,/g, ' ') : String(Math.round(n * 10) / 10));
const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
export const dayLabel = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d}-${MON[m - 1]}`;
};

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/** Pointer X -> indeks (bir nechta nuqtali grafiklar uchun) */
function useHover(n: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState<number | null>(null);
  const onMove = (e: PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || n === 0) return;
    const x = Math.min(Math.max(e.clientX - r.left, 0), r.width);
    setIdx(Math.min(n - 1, Math.max(0, Math.round((x / r.width) * (n - 1)))));
  };
  return { ref, idx, setIdx, handlers: { onPointerMove: onMove, onPointerDown: onMove, onPointerLeave: () => setIdx(null) } };
}

function Tooltip({ x, title, rows }: { x: number; title: string; rows: { color?: string; label: string; value: ReactNode }[] }) {
  // x — 0..1 nisbat; chetlarda ichkariga suriladi
  const left = `clamp(0px, calc(${x * 100}% - 70px), calc(100% - 140px))`;
  return (
    <div className="viz-tip" style={{ left }}>
      <b>{title}</b>
      {rows.map((r) => (
        <div key={r.label} className="viz-tip-row">
          {r.color && <i style={{ background: r.color }} />}
          <span>{r.label}</span>
          <b>{r.value}</b>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { color: string; label: string; value?: ReactNode; dashed?: boolean }[] }) {
  return (
    <div className="viz-legend">
      {items.map((i) => (
        <span key={i.label}>
          <i style={{ background: i.color, ...(i.dashed ? { background: 'none', borderTop: `2px dashed ${i.color}`, height: 0 } : {}) }} />
          {i.label}
          {i.value !== undefined && <b>{i.value}</b>}
        </span>
      ))}
    </div>
  );
}

// ---------------- Sparkline ----------------
export function Spark({ values, color = C.s1, height = 28 }: { values: number[]; color?: string; height?: number }) {
  const W = 100;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * W},${height - 2 - (v / max) * (height - 4)}`);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" width="100%" height={height} aria-hidden="true">
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// ---------------- Chiziqli grafik ----------------
export function LineChart({
  labels,
  series,
  height = 170,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[]; dashed?: boolean }[];
  height?: number;
}) {
  const W = 320;
  const H = height;
  const pad = { l: 28, r: 6, t: 8, b: 20 };
  const n = labels.length;
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const x = (i: number) => pad.l + (i / Math.max(1, n - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const { ref, idx, handlers } = useHover(n);
  const ticks = [0, max / 2, max];
  const xl = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1];

  return (
    <div className="viz" ref={ref} {...handlers}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={series.map((s) => s.name).join(', ')}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e6e9ef" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" className="viz-axis">{fmt(t)}</text>
          </g>
        ))}
        {xl.map((i) => (
          <text key={i} x={x(i)} y={H - 4} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="viz-axis">
            {dayLabel(labels[i])}
          </text>
        ))}
        {series.map((s, si) => (
          <g key={s.name}>
            {si === 0 && (
              <path
                d={`M${x(0)},${y(0)} ` + s.values.map((v, i) => `L${x(i)},${y(v)}`).join(' ') + ` L${x(n - 1)},${y(0)} Z`}
                fill={s.color}
                opacity={0.08}
              />
            )}
            <polyline
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeDasharray={s.dashed ? '5 4' : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
        ))}
        {idx !== null && (
          <g>
            <line x1={x(idx)} x2={x(idx)} y1={pad.t} y2={H - pad.b} stroke="#9aa3b2" strokeWidth={1} />
            {series.map((s) => (
              <circle key={s.name} cx={x(idx)} cy={y(s.values[idx])} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      {idx !== null && (
        <Tooltip x={idx / Math.max(1, n - 1)} title={dayLabel(labels[idx])} rows={series.map((s) => ({ color: s.color, label: s.name, value: fmt(s.values[idx]) }))} />
      )}
    </div>
  );
}

// ---------------- Kirim / chiqim (diverging ustunlar) ----------------
export function FlowChart({
  labels,
  inflow,
  outA,
  outB,
  names,
  height = 190,
}: {
  labels: string[];
  inflow: number[];
  outA: number[];
  outB: number[];
  names: [string, string, string];
  height?: number;
}) {
  const W = 320;
  const H = height;
  const pad = { l: 24, r: 4, t: 8, b: 20 };
  const n = labels.length;
  const maxUp = niceMax(Math.max(1, ...inflow));
  const maxDown = niceMax(Math.max(1, ...outA.map((a, i) => a + outB[i])));
  const total = maxUp + maxDown;
  const plotH = H - pad.t - pad.b;
  const zero = pad.t + (maxUp / total) * plotH;
  const scale = plotH / total;
  const slot = (W - pad.l - pad.r) / n;
  const bw = Math.max(2, Math.min(18, slot - 2));
  const cx = (i: number) => pad.l + slot * i + slot / 2;
  const { ref, idx, handlers } = useHover(n);
  const r = Math.min(4, bw / 2);

  // Yuqori uchi yumaloq ustun (asos tomoni to'g'ri)
  const barUp = (x: number, h: number) =>
    h <= 0 ? '' : `M${x - bw / 2},${zero} V${zero - h + r} Q${x - bw / 2},${zero - h} ${x - bw / 2 + r},${zero - h} H${x + bw / 2 - r} Q${x + bw / 2},${zero - h} ${x + bw / 2},${zero - h + r} V${zero} Z`;
  const barDown = (x: number, y0: number, h: number, round: boolean) => {
    if (h <= 0) return '';
    const y1 = y0 + h;
    if (!round) return `M${x - bw / 2},${y0} H${x + bw / 2} V${y1} H${x - bw / 2} Z`;
    return `M${x - bw / 2},${y0} H${x + bw / 2} V${y1 - r} Q${x + bw / 2},${y1} ${x + bw / 2 - r},${y1} H${x - bw / 2 + r} Q${x - bw / 2},${y1} ${x - bw / 2},${y1 - r} Z`;
  };

  return (
    <div className="viz" ref={ref} {...handlers}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={`${names[0]}, ${names[1]}, ${names[2]} kunlar bo‘yicha`}>
        <text x={pad.l - 6} y={pad.t + 8} textAnchor="end" className="viz-axis">{fmt(maxUp)}</text>
        <text x={pad.l - 6} y={H - pad.b} textAnchor="end" className="viz-axis">{fmt(maxDown)}</text>
        {idx !== null && <rect x={cx(idx) - slot / 2} y={pad.t} width={slot} height={plotH} fill="#eef1f5" rx={4} />}
        {labels.map((_, i) => {
          const a = outA[i] * scale;
          const b = outB[i] * scale;
          const gap = a > 0 && b > 0 ? 2 : 0;
          return (
            <g key={i}>
              <path d={barUp(cx(i), inflow[i] * scale)} fill={C.s1} />
              <path d={barDown(cx(i), zero + 1, a, b === 0)} fill={C.s3} />
              <path d={barDown(cx(i), zero + 1 + a + gap, Math.max(0, b - gap), true)} fill={C.s2} />
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={zero} y2={zero} stroke="#c9d1dc" strokeWidth={1} />
        {(n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1]).map((i) => (
          <text key={i} x={cx(i)} y={H - 4} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="viz-axis">
            {dayLabel(labels[i])}
          </text>
        ))}
      </svg>
      {idx !== null && (
        <Tooltip
          x={(idx + 0.5) / n}
          title={dayLabel(labels[idx])}
          rows={[
            { color: C.s1, label: names[0], value: `+${inflow[idx]}` },
            { color: C.s3, label: names[1], value: `−${outA[idx]}` },
            { color: C.s2, label: names[2], value: `−${outB[idx]}` },
            { label: 'Sof o‘zgarish', value: fmtSigned(inflow[idx] - outA[idx] - outB[idx]) },
          ]}
        />
      )}
    </div>
  );
}

export const fmtSigned = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

// ---------------- Gorizontal ustunlar ro'yxati ----------------
export function HBars({ items, color = C.s1, unit = '' }: { items: { name: string; value: number; sub?: string }[]; color?: string; unit?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <div className="viz-empty">Bu davrda ma’lumot yo‘q</div>;
  return (
    <div className="hbars">
      {items.map((it) => (
        <div key={it.name} className="hbar">
          <div className="hbar-top">
            <span className="hbar-name">{it.name}</span>
            <b>{fmt(it.value)}{unit}</b>
          </div>
          <div className="hbar-track"><i style={{ width: `${(it.value / max) * 100}%`, background: color }} /></div>
          {it.sub && <span className="hbar-sub">{it.sub}</span>}
        </div>
      ))}
    </div>
  );
}

// ---------------- Juft ustunlar: talab va taklif ----------------
export function PairBars({ items, aName, bName }: { items: { name: string; a: number; b: number }[]; aName: string; bName: string }) {
  const max = Math.max(1, ...items.flatMap((i) => [i.a, i.b]));
  if (!items.length) return <div className="viz-empty">Hali obunalar yo‘q</div>;
  return (
    <div className="hbars">
      <Legend items={[{ color: C.s2, label: aName }, { color: C.s1, label: bName }]} />
      {items.map((it) => {
        const gap = it.a - it.b;
        return (
          <div key={it.name} className="hbar">
            <div className="hbar-top">
              <span className="hbar-name">{it.name}</span>
              {gap > 0 && <span className="badge amber" style={{ fontSize: 11, padding: '2px 8px' }}>yuk kam</span>}
            </div>
            <div className="pair-row"><div className="hbar-track"><i style={{ width: `${(it.a / max) * 100}%`, background: C.s2 }} /></div><b>{it.a}</b></div>
            <div className="pair-row"><div className="hbar-track"><i style={{ width: `${(it.b / max) * 100}%`, background: C.s1 }} /></div><b>{it.b}</b></div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- Donut ----------------
export function Donut({ parts, center, sub }: { parts: { name: string; value: number; color: string }[]; center: ReactNode; sub?: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const R = 42;
  const L = 2 * Math.PI * R;
  const [hover, setHover] = useState<number | null>(null);
  const arcs = useMemo(() => {
    let acc = 0;
    return parts.map((p) => {
      const frac = total ? p.value / total : 0;
      const gap = parts.filter((x) => x.value > 0).length > 1 && frac > 0 ? 2 : 0;
      const a = { len: Math.max(0, frac * L - gap), off: -acc * L };
      acc += frac;
      return a;
    });
  }, [parts, total, L]);

  return (
    <div className="donut">
      <svg viewBox="0 0 110 110" width={110} height={110} role="img" aria-label={parts.map((p) => `${p.name}: ${p.value}`).join(', ')}>
        <circle cx={55} cy={55} r={R} fill="none" stroke="#eef1f5" strokeWidth={14} />
        {total > 0 &&
          parts.map((p, i) => (
            <circle
              key={p.name}
              cx={55}
              cy={55}
              r={R}
              fill="none"
              stroke={p.color}
              strokeWidth={hover === i ? 17 : 14}
              strokeDasharray={`${arcs[i].len} ${L}`}
              strokeDashoffset={arcs[i].off}
              transform="rotate(-90 55 55)"
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
              onPointerDown={() => setHover(i)}
            />
          ))}
        <text x={55} y={hover === null ? 58 : 54} textAnchor="middle" className="donut-c">
          {hover === null ? center : `${total ? Math.round((parts[hover].value / total) * 100) : 0}%`}
        </text>
        {hover !== null && <text x={55} y={68} textAnchor="middle" className="viz-axis">{parts[hover].name}</text>}
        {hover === null && sub && <text x={55} y={72} textAnchor="middle" className="viz-axis">{sub}</text>}
      </svg>
      <div className="donut-legend">
        {parts.map((p) => (
          <div key={p.name}>
            <i style={{ background: p.color }} />
            <span>{p.name}</span>
            <b>{fmt(p.value)}</b>
            <em>{total ? Math.round((p.value / total) * 100) : 0}%</em>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- Soatlar bo'yicha faollik ----------------
export function HourBars({ hours }: { hours: { hour: number; value: number }[] }) {
  const max = Math.max(1, ...hours.map((h) => h.value));
  const peak = hours.reduce((a, b) => (b.value > a.value ? b : a), hours[0]);
  const [hover, setHover] = useState<number | null>(null);
  const W = 320;
  const H = 110;
  const slot = W / 24;
  const bw = slot - 3;
  return (
    <div className="viz" onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="Soatlar bo‘yicha faollik">
        {hours.map((h, i) => {
          const bh = (h.value / max) * (H - 24);
          const x = i * slot + 1.5;
          return (
            <g key={h.hour} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={i * slot} y={0} width={slot} height={H - 16} fill="transparent" />
              <rect x={x} y={H - 16 - Math.max(bh, 2)} width={bw} height={Math.max(bh, 2)} rx={Math.min(3, bw / 2)} fill={h.value ? C.s1 : '#e6e9ef'} opacity={hover === null || hover === i ? 1 : 0.45} />
            </g>
          );
        })}
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} x={h * slot + slot / 2} y={H - 3} textAnchor="middle" className="viz-axis">{String(h).padStart(2, '0')}</text>
        ))}
      </svg>
      {hover !== null && (
        <Tooltip x={(hover + 0.5) / 24} title={`${String(hover).padStart(2, '0')}:00 – ${String(hover).padStart(2, '0')}:59`} rows={[{ color: C.s1, label: 'Harakatlar', value: hours[hover].value }]} />
      )}
      {peak?.value > 0 && <p className="viz-note">Eng faol vaqt: <b>{String(peak.hour).padStart(2, '0')}:00</b> — yuklarni shu vaqtdan oldin joylash ma’qul.</p>}
    </div>
  );
}

// ---------------- Voronka ----------------
export function Funnel({ steps }: { steps: { name: string; value: number }[] }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <div className="hbars">
      {steps.map((s, i) => {
        const pct = Math.round((s.value / top) * 100);
        const prev = i > 0 ? steps[i - 1].value : null;
        return (
          <div key={s.name} className="hbar">
            <div className="hbar-top">
              <span className="hbar-name">{s.name}</span>
              <b>{fmt(s.value)} <em style={{ fontStyle: 'normal', color: 'var(--muted)', fontWeight: 500 }}>· {pct}%</em></b>
            </div>
            <div className="hbar-track" style={{ height: 12 }}><i style={{ width: `${Math.max(pct, s.value ? 2 : 0)}%`, background: C.s1, opacity: 1 - i * 0.12 }} /></div>
            {prev !== null && prev > 0 && <span className="hbar-sub">oldingi bosqichdan {Math.round((s.value / prev) * 100)}%</span>}
          </div>
        );
      })}
    </div>
  );
}
