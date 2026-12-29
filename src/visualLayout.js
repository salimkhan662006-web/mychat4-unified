// UP-1b: the maths behind the app-drawn visuals (line, pie, table, flow). Pure functions only: no React, no DOM,
// so they are tested without a browser. The components in components/VisualCharts.jsx draw what these return.
//
// Colours: the validated categorical palette (dataviz reference, dark and light steps), checked on our card surfaces:
// every adjacent pair passes the colour-blind separation and contrast checks. Slots are used in this fixed order,
// never cycled: a pie has at most 8 parts and a line chart at most 4 series, so there is always a slot.

// The values are in styles/tokens.css, one set for each aesthetic. A download has no stylesheet, so visualExport.js
// writes the real colours into it.
export const SURFACE = "var(--chart-surface)"; // the card's own background; also the 2px gap between pie parts
export const INK = "var(--chart-ink)"; // main text
export const INK_2 = "var(--chart-ink-2)"; // secondary text: axes, legends, footers
export const GRID = "var(--chart-grid)";
export const PALETTE = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--chart-${n})`);
export const DASHES = ["", "6 4", "2 3", "10 4"]; // line series 2-4 also differ by dash, not by colour alone
export const FONT = "var(--font-ui), 'Segoe UI', system-ui, -apple-system, sans-serif";

export const NEW_FORMATS = new Set(["line", "pie", "table", "flow"]);

export function isNewVisual(spec) {
  return !!spec && typeof spec === "object" && NEW_FORMATS.has(spec.format);
}

// ------------------------------------------------------------------ numbers
const plain = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export function formatNumber(v) {
  if (typeof v !== "number" || !Number.isFinite(v)) return "";
  return plain.format(v);
}

export function formatTick(v) {
  if (Math.abs(v) >= 10000) return compact.format(v);
  return plain.format(v);
}

const PREFIX_UNITS = new Set(["$", "₹", "€", "£", "¥", "Rs", "Rs.", "US$"]);

export function withUnit(text, unit) {
  if (!unit || !text) return text;
  if (unit === "%") return `${text}%`;
  if (PREFIX_UNITS.has(unit)) return `${unit}${unit.length > 1 ? " " : ""}${text}`;
  return `${text} ${unit}`;
}

// Round tick values ("nice numbers") that cover [lo, hi] in about `count` steps.
export function niceTicks(lo, hi, count = 5) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (lo === hi) {
    const pad = lo === 0 ? 1 : Math.abs(lo) * 0.1;
    lo -= pad;
    hi += pad;
  }
  const raw = (hi - lo) / Math.max(1, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}

// ------------------------------------------------------------------ text fitting (no DOM: an average-width estimate)
export function textWidth(text, size = 12) {
  return String(text || "").length * size * 0.56;
}

export function clip(text, maxChars) {
  const t = String(text || "");
  return t.length > maxChars ? `${t.slice(0, Math.max(1, maxChars - 1))}…` : t;
}

// Up to `lines` lines of about `perLine` characters, breaking at spaces; the last line is clipped with "…".
export function wrapText(text, perLine, lines = 2) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const out = [];
  let cur = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= perLine) {
      cur = next;
      continue;
    }
    if (cur) out.push(cur);
    cur = w;
    if (out.length === lines - 1) {
      cur = words.slice(i).join(" ");
      break;
    }
  }
  if (cur) out.push(cur);
  return out.slice(0, lines).map((l, i, arr) => (i === arr.length - 1 ? clip(l, perLine) : l));
}

// ------------------------------------------------------------------ line chart
export const LINE_W = 640;
export const LINE_H = 260;

export function lineLayout(spec, width = LINE_W, height = LINE_H) {
  const all = spec.series.flatMap((s) => s.values).filter((v) => typeof v === "number");
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (lo >= 0 && lo <= hi * 0.5) lo = 0; // start at zero unless that would flatten the lines
  if (hi <= 0 && hi >= lo * 0.5) hi = 0;
  const ticks = niceTicks(lo, hi, 5);
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const labelW = Math.max(...ticks.map((t) => textWidth(formatTick(t), 11)));
  const pad = { top: 12, right: 16, bottom: 30, left: Math.ceil(labelW) + 14 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const n = spec.x.length;
  const xAt = (i) => pad.left + (n === 1 ? plotW / 2 : (i * plotW) / (n - 1));
  const yAt = (v) => pad.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  // x labels: show every k-th so they never overlap; always show the last one
  const widest = Math.max(...spec.x.map((l) => textWidth(l, 11))) + 10;
  const every = Math.max(1, Math.ceil((widest * n) / plotW));
  const xLabels = spec.x
    .map((label, i) => ({ label: clip(label, 14), x: xAt(i), i }))
    .filter((l) => l.i % every === 0 || l.i === n - 1)
    .filter((l, k, arr) => !(l.i === n - 1 && k > 0 && l.i - arr[k - 1].i < every)); // drop last if it would collide

  const series = spec.series.map((s, si) => {
    const points = s.values.map((v, i) => (typeof v === "number" ? { x: xAt(i), y: yAt(v), v, i } : null));
    // a gap (null) breaks the line into separate pieces
    const paths = [];
    let cur = [];
    points.forEach((p) => {
      if (p) cur.push(p);
      else if (cur.length) {
        paths.push(cur);
        cur = [];
      }
    });
    if (cur.length) paths.push(cur);
    return {
      name: s.name || `Series ${si + 1}`,
      color: PALETTE[si],
      dash: DASHES[si] || "",
      points: points.filter(Boolean),
      d: paths.filter((p) => p.length > 1).map((p) => p.map((q, k) => `${k ? "L" : "M"}${q.x.toFixed(1)},${q.y.toFixed(1)}`).join("")),
    };
  });
  const yTicks = ticks.map((t) => ({ v: t, y: yAt(t), label: formatTick(t) }));
  const columns = spec.x.map((label, i) => ({
    i,
    label,
    x: xAt(i),
    x0: i === 0 ? pad.left : (xAt(i - 1) + xAt(i)) / 2,
    x1: i === n - 1 ? width - pad.right : (xAt(i) + xAt(i + 1)) / 2,
  }));
  return { width, height, pad, plotW, plotH, yTicks, xLabels, series, columns, baseY: pad.top + plotH };
}

// ------------------------------------------------------------------ pie (ring)
export function pieLayout(spec, r = 100, inner = 62) {
  const total = spec.data.reduce((a, d) => a + d.value, 0);
  let angle = -Math.PI / 2;
  const cx = r;
  const cy = r;
  const parts = spec.data.map((d, i) => {
    const share = d.value / total;
    const a0 = angle;
    const a1 = angle + share * Math.PI * 2;
    angle = a1;
    return { ...d, i, share, color: PALETTE[i], a0, a1, d: ringPath(cx, cy, r, inner, a0, a1) };
  });
  // percentages that add up to exactly 100 (largest remainder), shown with one decimal only when needed
  const pct = roundShares(parts.map((p) => p.share * 100));
  parts.forEach((p, i) => (p.percent = pct[i]));
  return { size: r * 2, total, parts };
}

function ringPath(cx, cy, r, inner, a0, a1) {
  if (a1 - a0 >= Math.PI * 2 - 1e-9) a1 = a0 + Math.PI * 2 - 1e-4; // a single full ring
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`;
  return `M${p(r, a0)}A${r},${r} 0 ${large} 1 ${p(r, a1)}L${p(inner, a1)}A${inner},${inner} 0 ${large} 0 ${p(inner, a0)}Z`;
}

export function roundShares(values) {
  const decimals = values.some((v) => v > 0 && v < 1) ? 1 : 0;
  const f = Math.pow(10, decimals);
  const scaled = values.map((v) => v * f);
  const floors = scaled.map(Math.floor);
  let left = Math.round(100 * f) - floors.reduce((a, b) => a + b, 0);
  const order = scaled.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r);
  for (let k = 0; k < order.length && left > 0; k++, left--) floors[order[k].i] += 1;
  return floors.map((v) => v / f);
}

// ------------------------------------------------------------------ flow
export const NODE_W = 156;
export const NODE_H = 46;
const GAP_X = 28;
const GAP_Y = 54;
const SIDE = 34; // room on the right for arrows that go back up

export function flowLayout(spec) {
  const ids = spec.steps.map((s) => s.id);
  const out = new Map(ids.map((id) => [id, []]));
  spec.links.forEach((l) => out.get(l.from).push(l.to));

  // 1. back links (the ones that close a loop) are found with a depth-first walk in the given step order
  const state = new Map();
  const back = new Set();
  const visit = (id) => {
    state.set(id, 1);
    for (const to of out.get(id)) {
      if (state.get(to) === 1) back.add(`${id}>${to}`);
      else if (!state.get(to)) visit(to);
    }
    state.set(id, 2);
  };
  ids.forEach((id) => state.get(id) || visit(id));

  // 2. rows: a step sits one row below the lowest step that leads to it (longest path, back links ignored)
  const row = new Map(ids.map((id) => [id, 0]));
  for (let pass = 0; pass < ids.length; pass++) {
    let moved = false;
    spec.links.forEach((l) => {
      if (back.has(`${l.from}>${l.to}`)) return;
      if (row.get(l.to) < row.get(l.from) + 1) {
        row.set(l.to, row.get(l.from) + 1);
        moved = true;
      }
    });
    if (!moved) break;
  }
  const rows = [];
  ids.forEach((id) => {
    const r = row.get(id);
    (rows[r] = rows[r] || []).push(id);
  });
  const filled = rows.filter(Boolean);

  // 3. order inside a row: by the average position of the steps that lead to it (fewer crossings)
  const pos = new Map();
  filled.forEach((r, ri) => {
    if (ri > 0) {
      const score = (id) => {
        const from = spec.links.filter((l) => l.to === id && !back.has(`${l.from}>${l.to}`) && pos.has(l.from));
        return from.length ? from.reduce((a, l) => a + pos.get(l.from), 0) / from.length : Infinity;
      };
      r.sort((a, b) => score(a) - score(b));
    }
    r.forEach((id, k) => pos.set(id, k - (r.length - 1) / 2));
  });

  const widest = Math.max(...filled.map((r) => r.length));
  const hasBack = spec.links.some((l) => back.has(`${l.from}>${l.to}`));
  const innerW = widest * NODE_W + (widest - 1) * GAP_X;
  // room on BOTH sides, so a loop never has to cross a box in its own row; wide enough for the loop's label
  const backLabels = spec.links.filter((l) => back.has(`${l.from}>${l.to}`)).map((l) => clip(l.label || "", 18));
  const side = hasBack ? Math.max(SIDE, ...backLabels.map((t) => t.length * 6.6 + 22)) : 0;
  const width = innerW + 24 + side * 2;
  const height = filled.length * NODE_H + (filled.length - 1) * GAP_Y + 24;
  const label = new Map(spec.steps.map((s) => [s.id, s.label]));
  const nodes = new Map();
  filled.forEach((r, ri) => {
    const rowW = r.length * NODE_W + (r.length - 1) * GAP_X;
    const x0 = 12 + side + (innerW - rowW) / 2;
    r.forEach((id, k) => {
      const x = x0 + k * (NODE_W + GAP_X);
      const y = 12 + ri * (NODE_H + GAP_Y);
      nodes.set(id, { id, x, y, row: ri, lines: wrapText(label.get(id), 22, 2) });
    });
  });

  const edges = spec.links.map((l, i) => {
    const a = nodes.get(l.from);
    const b = nodes.get(l.to);
    const isBack = back.has(`${l.from}>${l.to}`);
    let d;
    let mid;
    if (isBack) {
      // out of the outer side of the step (left half: left side, right half: right side), along the margin,
      // into the same side of the earlier step
      const leftSide = a.x + NODE_W / 2 < 12 + side + innerW / 2;
      const y1 = a.y + NODE_H / 2;
      const y2 = b.y + NODE_H / 2;
      const x1 = leftSide ? a.x : a.x + NODE_W;
      const x2 = leftSide ? b.x - 6 : b.x + NODE_W + 6;
      const gx = leftSide ? 12 + side / 2 : 12 + side * 1.5 + innerW;
      const bend = leftSide ? -side / 2 : side / 2;
      d = `M${x1},${y1}C${gx + bend * 0.2},${y1} ${gx},${y1} ${gx},${(y1 + y2) / 2}S${gx + bend * 0.2},${y2} ${x2},${y2}`;
      mid = { x: gx, y: (y1 + y2) / 2 };
    } else if (b.row === a.row) {
      const left = a.x < b.x;
      const x1 = left ? a.x + NODE_W : a.x;
      const x2 = left ? b.x - 6 : b.x + NODE_W + 6;
      const y = a.y + NODE_H / 2;
      d = `M${x1},${y}L${x2},${y}`;
      mid = { x: (x1 + x2) / 2, y: y - 8 };
    } else {
      const x1 = a.x + NODE_W / 2;
      const y1 = a.y + NODE_H;
      const x2 = b.x + NODE_W / 2;
      const y2 = b.y - 6;
      const c = (y2 - y1) / 2;
      d = `M${x1},${y1}C${x1},${y1 + c} ${x2},${y2 - c} ${x2},${y2}`;
      mid = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
    }
    return { key: `${l.from}>${l.to}>${i}`, d, back: isBack, label: clip(l.label || "", 18), mid };
  });
  return { width, height, nodes: [...nodes.values()], edges };
}

// ------------------------------------------------------------------ table
export function isNumberCell(v) {
  return typeof v === "number" && Number.isFinite(v);
}

// A cell the model wrote as text but that is really an amount ("55 %", "22 000", "₹6,000"): right-aligned like a number.
const AMOUNT_TEXT = /^[\s₹$€£¥~≈]*[-+]?\d[\d,.\s\u00a0\u202f]*\s*(%|k|m|bn|lakh|crore)?$/i;
export function looksNumeric(v) {
  return isNumberCell(v) || (typeof v === "string" && AMOUNT_TEXT.test(v.trim()));
}

// Excel-friendly CSV: every cell quoted when needed; a cell that starts with = + - @ is prefixed with ' so a
// spreadsheet never runs it as a formula.
export function tableCsv(spec) {
  const cell = (v) => {
    let t = isNumberCell(v) ? String(v) : String(v ?? "");
    if (!isNumberCell(v) && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return [spec.columns, ...spec.rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

// ------------------------------------------------------------------ the words on a card
export function describe(spec) {
  switch (spec.format) {
    case "line": {
      const s = spec.series.length;
      return `Line chart · ${s} series · ${spec.x.length} points`;
    }
    case "pie":
      return `Pie chart · ${spec.data.length} parts`;
    case "table":
      return `Table · ${spec.rows.length} rows · ${spec.columns.length} columns`;
    case "flow":
      return `Flow · ${spec.steps.length} steps`;
    default:
      return "";
  }
}

export function defaultTitle(spec) {
  if (spec.title) return spec.title;
  return { line: "Line chart", pie: "Pie chart", table: "Table", flow: "Flow" }[spec.format] || "Visual";
}

// The name on the "B" pill under an answer.
export function viewLabel(spec) {
  return { line: "Line graph", pie: "Pie chart", table: "Table", flow: "Flow", tree: "Tree", chart: "Bar chart" }[spec?.format] || "Visual";
}

export function hasNumbers(spec) {
  if (spec.format === "line" || spec.format === "pie") return true;
  if (spec.format === "table") return spec.rows.some((r) => r.some((c) => isNumberCell(c) || /\d/.test(String(c))));
  return false;
}

// The footer: where the card came from, and what the app did or did not check.
export function footerText(spec) {
  // The server compares every number in the visual with the numbers written in the answer (spec.check).
  const from = "Suggested by the AI";
  const check = spec.check && typeof spec.check.numbers === "number" && typeof spec.check.missing === "number" ? spec.check : null;
  if (check && check.numbers > 0) {
    if (check.missing === 0) {
      return { from, note: "Every number appears in the answer above. The answer itself is not fact-checked.", tone: "ok" };
    }
    const n = check.missing;
    return { from, note: `${n} ${n === 1 ? "number is" : "numbers are"} not in the answer above. Check before using it.`, tone: "warn" };
  }
  if (hasNumbers(spec)) return { from, note: "Numbers come from the AI and are not checked.", tone: "plain" };
  return { from, note: "Drawn from the AI's answer, not checked.", tone: "plain" };
}

export function fileBase(spec) {
  const t = defaultTitle(spec)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return t || "visual";
}
