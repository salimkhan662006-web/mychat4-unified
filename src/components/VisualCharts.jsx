// UP-1b: the four visuals the app draws itself, in plain SVG (no chart library): line, pie (ring), flow, table.
// The maths is in visualLayout.js. Colours and fonts are written as SVG attributes (not CSS classes) so the
// same drawing can be downloaded as a stand-alone SVG or PNG. Anything marked data-hover is the hover layer
// and is left out of a download.
import { useEffect, useRef, useState } from "react";
import {
  INK, INK_2, GRID, SURFACE, FONT, NODE_W, NODE_H, LINE_W,
  lineLayout, pieLayout, flowLayout, formatNumber, withUnit, isNumberCell, looksNumeric,
} from "../visualLayout";

function Tip({ x, y, children, flip }) {
  return (
    <div className="vz-tip" style={{ left: `${x}%`, top: `${y}%`, transform: flip ? "translate(-100%, -110%)" : "translate(-50%, -115%)" }}>
      {children}
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="vz-legend">
      {items.map((it, i) => (
        <span key={i} className="vz-legend-item">
          <svg width="22" height="10" aria-hidden="true">
            <line x1="1" y1="5" x2="21" y2="5" stroke={it.color} strokeWidth="2.5" strokeDasharray={it.dash || undefined} />
          </svg>
          {it.name}
        </span>
      ))}
    </div>
  );
}

// The drawing is laid out for the width it really has (320 to 640 units), so its labels stay readable on a phone
// instead of being shrunk with the whole picture.
function useFitWidth(max) {
  const ref = useRef(null);
  const [w, setW] = useState(max);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => {
      const next = Math.max(320, Math.min(max, Math.round(e.contentRect.width)));
      setW((cur) => (Math.abs(cur - next) > 8 ? next : cur));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [max]);
  return [ref, w];
}

// ------------------------------------------------------------------ line
export function LineChart({ spec }) {
  const [boxRef, fitW] = useFitWidth(LINE_W);
  const L = lineLayout(spec, fitW, fitW < 480 ? 220 : 260);
  const [hover, setHover] = useState(null);
  const col = hover === null ? null : L.columns[hover];
  const summary = `${spec.title || "Line chart"}: ${L.series.map((s) => s.name).join(", ")} over ${spec.x[0]} to ${spec.x[spec.x.length - 1]}`;

  return (
    <div className="vz-line">
      {L.series.length > 1 && <Legend items={L.series} />}
      <div className="vz-plot" ref={boxRef} onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${L.width} ${L.height}`} role="img" aria-label={summary} className="vz-svg" data-vz="line" fontFamily={FONT}>
          {L.yTicks.map((t) => (
            <g key={t.v}>
              <line x1={L.pad.left} x2={L.width - L.pad.right} y1={t.y} y2={t.y} stroke={GRID} strokeWidth="1" />
              <text x={L.pad.left - 8} y={t.y + 4} textAnchor="end" fontSize="11" fill={INK_2}>{t.label}</text>
            </g>
          ))}
          {L.xLabels.map((l) => (
            <text key={l.i} x={l.x} y={L.height - 10} textAnchor="middle" fontSize="11" fill={INK_2}>{l.label}</text>
          ))}
          {col && <line data-hover="1" x1={col.x} x2={col.x} y1={L.pad.top} y2={L.baseY} stroke={INK_2} strokeWidth="1" strokeDasharray="3 3" />}
          {L.series.map((s, si) => (
            <g key={si}>
              {s.d.map((d, k) => (
                <path key={k} d={d} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash || undefined} strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {s.points.map((p) => (
                <circle key={p.i} cx={p.x} cy={p.y} r={hover === p.i ? 5 : 3.5} fill={s.color} stroke={SURFACE} strokeWidth="2" />
              ))}
            </g>
          ))}
          {L.columns.map((c) => (
            <rect
              key={c.i}
              data-hover="1"
              x={c.x0}
              y={0}
              width={Math.max(1, c.x1 - c.x0)}
              height={L.height}
              fill="transparent"
              onPointerEnter={() => setHover(c.i)}
              onPointerDown={() => setHover(c.i)}
            />
          ))}
        </svg>
        {col && (
          <Tip x={(col.x / L.width) * 100} y={(L.pad.top / L.height) * 100 + 8} flip={col.x > L.width * 0.75}>
            <div className="vz-tip-head">{spec.x[col.i]}</div>
            {L.series.map((s, si) => {
              const v = spec.series[si].values[col.i];
              return (
                <div key={si} className="vz-tip-row">
                  <span className="vz-swatch" style={{ background: s.color }} />
                  {L.series.length > 1 && <span className="vz-tip-name">{s.name}</span>}
                  <b>{v === null || v === undefined ? "no value" : withUnit(formatNumber(v), spec.unit)}</b>
                </div>
              );
            })}
          </Tip>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ pie (drawn as a ring)
export function PieChart({ spec }) {
  const P = pieLayout(spec);
  const [hover, setHover] = useState(null);
  const center = hover === null ? null : P.parts[hover];
  const summary = `${spec.title || "Pie chart"}: ${P.parts.map((p) => `${p.label} ${p.percent}%`).join(", ")}`;

  return (
    <div className="vz-pie" onPointerLeave={() => setHover(null)}>
      <div className="vz-pie-ring">
        <svg viewBox={`-4 -4 ${P.size + 8} ${P.size + 8}`} role="img" aria-label={summary} className="vz-svg" data-vz="pie" fontFamily={FONT}>
          {P.parts.map((p) => (
            <path
              key={p.i}
              d={p.d}
              fill={p.color}
              stroke={SURFACE}
              strokeWidth="2"
              opacity={hover === null || hover === p.i ? 1 : 0.45}
              onPointerEnter={() => setHover(p.i)}
              onPointerDown={() => setHover(p.i)}
            />
          ))}
          {center ? (
            <g data-hover="1">
              <text x={P.size / 2} y={P.size / 2 - 2} textAnchor="middle" fontSize="20" fontWeight="650" fill={INK}>{center.percent}%</text>
              <text x={P.size / 2} y={P.size / 2 + 16} textAnchor="middle" fontSize="11" fill={INK_2}>{center.label.slice(0, 16)}</text>
            </g>
          ) : (
            spec.unit !== "%" && (
              <g>
                <text x={P.size / 2} y={P.size / 2 - 2} textAnchor="middle" fontSize="16" fontWeight="650" fill={INK}>{withUnit(formatNumber(P.total), spec.unit)}</text>
                <text x={P.size / 2} y={P.size / 2 + 15} textAnchor="middle" fontSize="11" fill={INK_2}>total</text>
              </g>
            )
          )}
        </svg>
      </div>
      <ul className="vz-pie-legend">
        {P.parts.map((p) => (
          <li
            key={p.i}
            className={hover === p.i ? "on" : ""}
            onPointerEnter={() => setHover(p.i)}
            onPointerDown={() => setHover(p.i)}
          >
            <span className="vz-swatch" style={{ background: p.color }} />
            <span className="vz-pie-label">{p.label}</span>
            <span className="vz-pie-value">{withUnit(formatNumber(p.value), spec.unit)}</span>
            <span className="vz-pie-pct">{p.percent}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ flow
export function FlowChart({ spec }) {
  const F = flowLayout(spec);
  const summary = `${spec.title || "Flow"}: ${spec.steps.map((s) => s.label).join(", then ")}`;
  return (
    <div className="vz-flow-scroll">
      <svg
        viewBox={`0 0 ${F.width} ${F.height}`}
        role="img"
        aria-label={summary}
        className="vz-svg vz-flow"
        data-vz="flow"
        fontFamily={FONT}
        style={{ maxWidth: `${F.width}px`, minWidth: `${Math.min(F.width, 520)}px` }}
      >
        <defs>
          <marker id="vz-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0L10,5L0,10z" fill={INK_2} />
          </marker>
        </defs>
        {F.edges.map((e) => (
          <path key={e.key} d={e.d} fill="none" stroke={INK_2} strokeWidth="1.5" strokeDasharray={e.back ? "5 4" : undefined} markerEnd="url(#vz-arrow)" />
        ))}
        {F.nodes.map((n, i) => (
          <g key={n.id}>
            <rect x={n.x} y={n.y} width={NODE_W} height={NODE_H} rx="10" fill="var(--chart-node)" stroke={i === 0 ? "var(--chart-2)" : "var(--chart-node-edge)"} strokeWidth="1.2" />
            {n.lines.map((line, k) => (
              <text
                key={k}
                x={n.x + NODE_W / 2}
                y={n.y + NODE_H / 2 + (k - (n.lines.length - 1) / 2) * 15 + 4}
                textAnchor="middle"
                fontSize="12.5"
                fill={INK}
              >
                {line}
              </text>
            ))}
          </g>
        ))}
        {F.edges.filter((e) => e.label).map((e) => (
          <g key={`l-${e.key}`}>
            <rect x={e.mid.x - e.label.length * 3.3 - 5} y={e.mid.y - 9} width={e.label.length * 6.6 + 10} height="16" rx="5" fill={SURFACE} />
            <text x={e.mid.x} y={e.mid.y + 3} textAnchor="middle" fontSize="11" fill={INK_2}>{e.label}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

// ------------------------------------------------------------------ table (a real HTML table: selectable, readable)
export function TableView({ spec }) {
  const numeric = spec.columns.map((_, ci) => spec.rows.every((r) => looksNumeric(r[ci]) || r[ci] === ""));
  return (
    <div className="vz-table-wrap">
      <table className="vz-table">
        <thead>
          <tr>
            {spec.columns.map((c, i) => (
              <th key={i} className={numeric[i] ? "num" : ""} scope="col">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {spec.rows.map((r, ri) => (
            <tr key={ri}>
              {r.map((cell, ci) =>
                ci === 0 ? (
                  <th key={ci} scope="row" className={numeric[ci] ? "num" : ""}>{isNumberCell(cell) ? formatNumber(cell) : cell}</th>
                ) : (
                  <td key={ci} className={numeric[ci] ? "num" : ""}>{isNumberCell(cell) ? formatNumber(cell) : cell}</td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function VisualBody({ spec }) {
  if (spec.format === "line") return <LineChart spec={spec} />;
  if (spec.format === "pie") return <PieChart spec={spec} />;
  if (spec.format === "flow") return <FlowChart spec={spec} />;
  if (spec.format === "table") return <TableView spec={spec} />;
  return null;
}
