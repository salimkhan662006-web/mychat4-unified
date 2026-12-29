// UP-1b: Download SVG / PNG / CSV for the app-drawn visuals. Everything happens in this browser: nothing is
// uploaded. The download is a stand-alone picture on the card's own background with the title, the legend and
// the "not checked" footer, so it still says where its numbers came from when it is shared.
import {
  INK, INK_2, SURFACE, GRID, FONT, PALETTE, DASHES,
  defaultTitle, describe, footerText, fileBase, tableCsv, textWidth, clip,
  isNumberCell, looksNumeric, formatNumber, withUnit, pieLayout,
} from "./visualLayout";
import { colorValue } from "./looks";

const PAD = 24;

// The colours are names from tokens.css; a file on its own needs the values.
const withColours = (svg) => svg.replace(/var\((--[\w-]+)\)/g, (_, name) => colorValue(name).replace(/"/g, "'"));

export function esc(t) {
  return String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// The drawing on screen, without its hover layer, as SVG markup plus its size.
export function chartMarkup(svgEl) {
  const clone = svgEl.cloneNode(true);
  clone.querySelectorAll("[data-hover]").forEach((n) => n.remove());
  const vb = (svgEl.getAttribute("viewBox") || "0 0 100 100").split(/\s+/).map(Number);
  return { inner: clone.innerHTML, vb };
}

function legendRow(items, x, y) {
  let cx = x;
  return items
    .map((it) => {
      const w = textWidth(it.name, 12) + 40;
      const g = `<g transform="translate(${cx},${y})"><line x1="0" y1="0" x2="20" y2="0" stroke="${it.color}" stroke-width="2.5"${it.dash ? ` stroke-dasharray="${it.dash}"` : ""}/><text x="26" y="4" font-size="12" fill="${INK_2}">${esc(it.name)}</text></g>`;
      cx += w;
      return g;
    })
    .join("");
}

function frame(spec, width, bodyH, body) {
  const f = footerText(spec);
  const title = clip(defaultTitle(spec), 70);
  const H = PAD + 22 + 18 + 14 + bodyH + 14 + 18 + PAD;
  const footY = H - PAD - 4;
  return withColours(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" font-family="${esc(FONT)}">` +
    `<rect width="100%" height="100%" rx="14" fill="${SURFACE}"/>` +
    `<text x="${PAD}" y="${PAD + 16}" font-size="17" font-weight="650" fill="${INK}">${esc(title)}</text>` +
    `<text x="${PAD}" y="${PAD + 36}" font-size="11.5" fill="${INK_2}">${esc(describe(spec))}</text>` +
    `<g transform="translate(0,${PAD + 54})">${body}</g>` +
    `<text x="${PAD}" y="${footY}" font-size="11" fill="${INK_2}">${esc(`${f.from} · ${f.note}`)}</text>` +
    `</svg>`
  );
}

// The whole downloadable SVG. `svgEl` is the drawing on screen (not needed for a table).
export function buildSvg(spec, svgEl) {
  if (spec.format === "table") return tableSvg(spec);
  const { inner, vb } = chartMarkup(svgEl);
  const [vx, vy, vw, vh] = vb;

  if (spec.format === "pie") {
    const P = pieLayout(spec);
    const ring = 200;
    const rows = P.parts
      .map((p, i) => {
        const y = i * 26 + 14;
        return (
          `<rect x="0" y="${y - 9}" width="12" height="12" rx="3" fill="${p.color}"/>` +
          `<text x="20" y="${y + 1}" font-size="12.5" fill="${INK}">${esc(clip(p.label, 32))}</text>` +
          `<text x="300" y="${y + 1}" font-size="12.5" text-anchor="end" fill="${INK_2}">${esc(withUnit(formatNumber(p.value), spec.unit))}  ·  ${p.percent}%</text>`
        );
      })
      .join("");
    const bodyH = Math.max(ring, P.parts.length * 26);
    const width = PAD + ring + 32 + 300 + PAD;
    const body =
      `<svg x="${PAD}" y="0" width="${ring}" height="${ring}" viewBox="${vx} ${vy} ${vw} ${vh}">${inner}</svg>` +
      `<g transform="translate(${PAD + ring + 32},${(bodyH - P.parts.length * 26) / 2})">${rows}</g>`;
    return frame(spec, width, bodyH, body);
  }

  const width = Math.max(520, vw + PAD * 2);
  let legendH = 0;
  let legend = "";
  if (spec.format === "line" && spec.series.length > 1) {
    legendH = 26;
    legend = legendRow(spec.series.map((s, i) => ({ name: s.name || `Series ${i + 1}`, color: PALETTE[i], dash: DASHES[i] })), PAD, 6);
  }
  const body = legend + `<svg x="${(width - vw) / 2}" y="${legendH}" width="${vw}" height="${vh}" viewBox="${vx} ${vy} ${vw} ${vh}">${inner}</svg>`;
  return frame(spec, width, vh + legendH, body);
}

export function tableSvg(spec) {
  const size = 12.5;
  const cellText = (v) => (isNumberCell(v) ? formatNumber(v) : clip(String(v ?? ""), 40));
  const widths = spec.columns.map((c, ci) =>
    Math.min(300, Math.max(textWidth(c, size) + 6, ...spec.rows.map((r) => textWidth(cellText(r[ci]), size))) + 24)
  );
  const numeric = spec.columns.map((_, ci) => spec.rows.every((r) => looksNumeric(r[ci]) || r[ci] === ""));
  const rowH = 30;
  const tableW = widths.reduce((a, b) => a + b, 0);
  const width = Math.max(480, tableW + PAD * 2);
  let x = PAD;
  const xs = widths.map((w) => {
    const at = x;
    x += w;
    return at;
  });
  const cellAt = (ci, y, text, bold) => {
    const right = numeric[ci];
    const tx = right ? xs[ci] + widths[ci] - 12 : xs[ci] + 12;
    return `<text x="${tx}" y="${y}" font-size="${size}" ${right ? 'text-anchor="end" ' : ""}${bold ? 'font-weight="650" ' : ""}fill="${bold ? INK : INK}">${esc(text)}</text>`;
  };
  let body = `<rect x="${PAD}" y="0" width="${tableW}" height="${rowH}" rx="6" fill="${GRID}" fill-opacity="0.75"/>`;
  body += spec.columns.map((c, ci) => cellAt(ci, 20, clip(c, 40), true)).join("");
  spec.rows.forEach((r, ri) => {
    const y = (ri + 1) * rowH;
    body += `<line x1="${PAD}" x2="${PAD + tableW}" y1="${y}" y2="${y}" stroke="${GRID}"/>`;
    body += r.map((v, ci) => cellAt(ci, y + 20, cellText(v), ci === 0)).join("");
  });
  return frame(spec, width, (spec.rows.length + 1) * rowH, body);
}

// ------------------------------------------------------------------ saving files
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadSvg(spec, svgEl) {
  const text = buildSvg(spec, svgEl);
  saveBlob(new Blob([text], { type: "image/svg+xml;charset=utf-8" }), `${fileBase(spec)}.svg`);
}

export function downloadCsv(spec) {
  // The BOM makes Excel read accents and symbols (₹, é) correctly.
  saveBlob(new Blob(["\ufeff" + tableCsv(spec)], { type: "text/csv;charset=utf-8" }), `${fileBase(spec)}.csv`);
}

// PNG at 2x: the same SVG, drawn onto a canvas in this browser.
export function downloadPng(spec, svgEl, scale = 2) {
  const text = buildSvg(spec, svgEl);
  const m = /width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"/.exec(text);
  const w = m ? Number(m[1]) : 800;
  const h = m ? Number(m[2]) : 600;
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml;charset=utf-8" }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d");
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error("PNG failed"));
        saveBlob(blob, `${fileBase(spec)}.png`);
        resolve();
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("PNG failed"));
    };
    img.src = url;
  });
}
