// UP-1a: decides which group names (hull labels) the graph shows, so they never pile up.
// Pure logic (no Pixi), so it can be tested on its own.
//
// Rules:
// - The selected group's name, then the hovered group's name, are always shown (on top),
//   and so are the names of the groups that hold the file under the pointer (extraPinned).
// - Then bigger groups first: a name is hidden when its box would overlap a name already shown.
// - Zoomed far out, the other names fade away (like file names do), from k = 0.6 down to k = 0.3.
//
// items: [{ id, x, y, w, h, size }]  x,y = the label's anchor (bottom centre) in world units,
//                                    w,h = its size in world units, size = number of files.
// Returns Map(id -> { visible, alpha }).

const FADE_FROM = 0.6;
const FADE_TO = 0.3;
const PAD_PX = 4; // empty space kept between two names, in screen pixels

export function hullLabelZoomAlpha(k) {
  if (k >= FADE_FROM) return 1;
  if (k <= FADE_TO) return 0;
  return (k - FADE_TO) / (FADE_FROM - FADE_TO);
}

function boxOf(it, pad) {
  return { x0: it.x - it.w / 2 - pad, x1: it.x + it.w / 2 + pad, y0: it.y - it.h - pad, y1: it.y + pad };
}

function overlaps(a, b) {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

export function layoutHullLabels(items, { k = 1, selectedId = null, hoverId = null, extraPinned = null } = {}) {
  const extra = extraPinned instanceof Set ? extraPinned : new Set(extraPinned || []);
  const za = hullLabelZoomAlpha(k);
  const pad = PAD_PX / Math.max(k, 0.01) / 2;
  const rank = (it) => (it.id === selectedId ? 0 : it.id === hoverId ? 1 : extra.has(it.id) ? 2 : 3);
  const order = [...items].sort(
    (a, b) => rank(a) - rank(b) || (b.size || 0) - (a.size || 0) || String(a.id).localeCompare(String(b.id))
  );
  const placed = [];
  const out = new Map();
  for (const it of order) {
    const pinned = it.id === selectedId || it.id === hoverId || extra.has(it.id);
    const box = boxOf(it, pad);
    const clash = placed.some((p) => overlaps(p, box));
    if (!pinned && (za === 0 || clash)) {
      out.set(it.id, { visible: false, alpha: 0 });
      continue;
    }
    placed.push(box);
    out.set(it.id, { visible: true, alpha: pinned ? 1 : 0.85 * za });
  }
  return out;
}
