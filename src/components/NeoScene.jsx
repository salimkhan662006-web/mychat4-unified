// NeoXA's background: a skyline inside a dome of dawn light, the sky rail above it and circuit lines in front.
// Two canvases, one on the other: the city is only drawn again when the mouse moves it, the small moving lights many times
// a second. That keeps it cheap for phones. Nothing here makes React draw again.
import { useEffect, useRef } from "react";
import { useAppearance } from "../AppearanceContext";
import { fit, inks, numbers, rgba, runLoop } from "./neoDraw";

// Everything is kept as parts of the width and height, so a phone that shows or hides its address bar changes nothing.
function plan(small) {
  const r = numbers(small ? 7 : 11);
  const towerCount = small ? 11 : 17;
  const traceCount = small ? 9 : 16;
  return {
    stars: Array.from({ length: small ? 85 : 140 }, (_, i) => {
      const layer = i % 3 === 0 ? 3 : i % 2 === 0 ? 2 : 1;
      return { x: r(), y: r(), layer, size: [0.6, 0.9, 1.25][layer - 1], alpha: [0.14, 0.24, 0.42][layer - 1] };
    }),
    towers: Array.from({ length: towerCount }, (_, i) => {
      const at = i / (towerCount - 1) - 0.5;
      const bell = Math.exp(-((at * 3.1) ** 2)); // the tallest in the middle
      return { at, width: 16 + r() * 24, height: 0.08 + bell * 0.24 + r() * 0.06, fin: r() > 0.45, side: r() > 0.5 ? 1 : -1, floors: Math.floor(2 + r() * 4), sloped: r() > 0.62, depth: 5 + (i % 3) * 2.5 };
    }),
    traces: Array.from({ length: traceCount }, (_, i) => ({
      left: i % 2 === 0, y: 0.72 + (i / traceCount) * 0.28, a: 0.18 + r() * 0.28, jog: (r() - 0.5) * 44, b: 0.12 + r() * 0.24, phase: r(), speed: 0.12 + r() * 0.18, warm: r() > 0.5,
    })),
  };
}

const PODS = [0, 0.54];
const mod = (n, by) => ((n % by) + by) % by;

const brush = (ctx, c, k) => ({
  line: (alpha, width, rgb = c.ink) => { ctx.strokeStyle = rgba(rgb, alpha * k); ctx.lineWidth = width; ctx.stroke(); },
  dot: (x, y, size, alpha, rgb) => { ctx.beginPath(); ctx.arc(x, y, size, 0, 6.29); ctx.fillStyle = rgba(rgb, alpha * k); ctx.fill(); },
});

// A point of the sky rail: u from 0 (left) to 1 (right)
const railOf = (w, h, p) => {
  const y0 = h * 0.29 - p.y * 5, y1 = h * 0.13 - p.y * 8, y2 = h * 0.21 - p.y * 5;
  return (u, off = 0) => { const v = 1 - u; return [v * v * -40 + 2 * v * u * w * 0.48 + u * u * (w + 40), v * v * (y0 + off) + 2 * v * u * (y1 + off) + u * u * (y2 + off)]; };
};

// The four corners of a circuit line, and how close the mouse is to it
function traceOf(tr, w, h, p) {
  const dir = tr.left ? 1 : -1;
  const ax = tr.left ? 0 : w, ay = tr.y * h;
  const bx = ax + dir * w * tr.a, dx = bx + dir * Math.abs(tr.jog);
  const dy = Math.max(h * 0.72 + 8, Math.min(h - 10, ay + tr.jog));
  const far = Math.hypot(p.px - dx, p.py - dy);
  return { pts: [[ax, ay], [bx, ay], [dx, dy], [dx + dir * w * tr.b, dy]], near: far < 160 ? (1 - far / 160) * 0.45 : 0 };
}

function paintCity({ ctx, w, h }, { stars, towers, traces }, c, k, p) {
  ctx.clearRect(0, 0, w, h);
  const base = h * 0.72;
  const { line, dot } = brush(ctx, c, k);
  for (const s of stars) {
    dot(mod(s.x * w - p.x * s.layer * 6.5, w), mod(s.y * h * 0.72 - p.y * s.layer * 4.5, h * 0.75), s.size, s.alpha, c.ink);
  }

  // the dome of light
  const cx = w * 0.5 - p.x * 8;
  const dome = Math.min(Math.max(w * 0.36, 190), Math.max(330, h * 0.42));
  const light = ctx.createRadialGradient(cx, base, dome * 0.1, cx, base, dome * 1.15);
  light.addColorStop(0, rgba(c.glow, 0.2 * k));
  light.addColorStop(0.55, rgba(c.glow, 0.09 * k));
  light.addColorStop(1, rgba(c.glow, 0));
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.arc(cx, base, dome * 1.15, Math.PI, 0); ctx.fill();
  ctx.setLineDash([3, 7]);
  ctx.beginPath(); ctx.arc(cx, base, dome * 0.78, Math.PI, 0); line(0.1, 0.7);
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(cx, base, dome, Math.PI, 0); line(0.16, 0.95);

  // the towers
  const wide = Math.min(Math.max(w * 0.66, 250), dome * 1.88);
  for (const b of towers) {
    const x = cx + b.at * wide - p.x * b.depth;
    const tall = b.height * h;
    const y = base - tall;
    const half = b.width / 2;
    ctx.beginPath();
    ctx.moveTo(x - half, base); ctx.lineTo(x - half, b.sloped ? y + 10 : y); ctx.lineTo(x + half, y); ctx.lineTo(x + half, base);
    const wall = ctx.createLinearGradient(0, y, 0, base);
    wall.addColorStop(0, rgba(c.wallTop, 0.86 * Math.min(1, k + 0.1)));
    wall.addColorStop(1, rgba(c.wallFoot, 0.9 * Math.min(1, k + 0.1)));
    ctx.fillStyle = wall; ctx.fill();
    line(0.18, 0.8);
    ctx.beginPath();
    for (let f = 1; f < b.floors; f++) { const fy = y + (tall / b.floors) * f; ctx.moveTo(x - b.width * 0.34, fy); ctx.lineTo(x + b.width * 0.34, fy); }
    line(0.075, 0.6);
    if (b.fin) { ctx.beginPath(); ctx.moveTo(x + b.width * 0.32 * b.side, y + 6); ctx.lineTo(x + b.width * 0.32 * b.side, y + tall * 0.56); line(0.45, 1.3, c.warm); }
  }

  // the sky rail
  const rail = railOf(w, h, p);
  for (const off of [-6, 6]) {
    ctx.beginPath(); ctx.moveTo(...rail(0, off));
    for (let i = 1; i <= 40; i++) ctx.lineTo(...rail(i / 40, off));
    line(off < 0 ? 0.16 : 0.28, off < 0 ? 0.8 : 1.35);
  }
  ctx.beginPath();
  for (let i = 1; i < 24; i++) { ctx.moveTo(...rail(i / 24, -6)); ctx.lineTo(...rail(i / 24, 6)); }
  line(0.18, 0.85);

  // the deck in front, with its circuit lines
  ctx.fillStyle = rgba(c.deck, 0.93);
  ctx.fillRect(0, base, w, h - base);
  ctx.beginPath(); ctx.moveTo(0, base); ctx.lineTo(w, base); line(0.18, 0.85);
  for (const tr of traces) {
    const { pts, near } = traceOf(tr, w, h, p);
    const rgb = tr.warm ? c.warm : c.ink;
    ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    line(0.17 + near, 0.95 + near * 0.9, rgb);
    dot(...pts[1], 2 + near * 1.4, 0.5 + near, rgb);
    dot(...pts[3], 2 + near * 1.4, 0.5 + near, rgb);
  }
}

function paintLights({ ctx, w, h }, { traces }, c, k, t, p, ping) {
  ctx.clearRect(0, 0, w, h);
  const { line, dot } = brush(ctx, c, k);
  const rail = railOf(w, h, p);
  ctx.lineCap = "round";
  PODS.forEach((start, i) => {
    const head = mod(t * 0.039 + start, 1);
    const rgb = i ? c.warm : c.ink;
    ctx.beginPath(); ctx.moveTo(...rail(head));
    for (let s = 1; s <= 6; s++) ctx.lineTo(...rail(head - s * 0.009));
    line(0.8, 3.2, rgb);
    dot(...rail(head + 0.004), 2.1, 1.2, rgb);
  });
  for (const tr of traces) {
    const { pts } = traceOf(tr, w, h, p);
    const along = mod(tr.phase + t * tr.speed, 1) * 3;
    const i = Math.min(2, Math.floor(along));
    dot(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * (along - i), pts[i][1] + (pts[i + 1][1] - pts[i][1]) * (along - i), 1.8, 0.85, tr.warm ? c.warm : c.ink);
  }
  // one wide ring when a message goes out
  const age = t - ping;
  if (age >= 0 && age < 1.6) { ctx.beginPath(); ctx.arc(w * 0.5, h * 0.86, 12 + (age / 1.6) * Math.hypot(w, h) * 0.9, 0, 6.29); line((1 - age / 1.6) * 0.28, 1); }
}

export default function NeoScene({ busy }) {
  const city = useRef(null);
  const lights = useRef(null);
  const ping = useRef(-10);
  const { settings } = useAppearance();
  const strength = 0.2 + settings.wallOpacity * 1.2; // calm 0.44, balanced 0.8, vivid 1.1
  const calm = settings.wallOpacity <= 0.2;
  const tone = settings.neoTone;

  useEffect(() => {
    if (busy) ping.current = performance.now() / 1000;
  }, [busy]);

  useEffect(() => {
    const colours = inks();
    const p = { tx: 0, ty: 0, x: 0, y: 0, px: -1000, py: -1000 };
    let back, front, things, stop;
    let moved = false;
    const start = () => {
      stop?.();
      back = fit(city.current);
      front = fit(lights.current);
      const small = back.w < 640;
      things = plan(small);
      paintCity(back, things, colours, strength, p);
      stop = runLoop((t) => {
        const dx = p.tx - p.x, dy = p.ty - p.y;
        if (moved || Math.abs(dx) + Math.abs(dy) > 0.004) {
          p.x += dx * 0.09; p.y += dy * 0.09;
          moved = false;
          paintCity(back, things, colours, strength, p);
        }
        paintLights(front, things, colours, strength, t, p, ping.current);
      }, { fps: small ? 20 : 30, still: calm });
    };
    const size = new ResizeObserver(start);
    size.observe(city.current);
    const onMove = (e) => {
      if (e.pointerType !== "mouse") return;
      p.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      p.ty = (e.clientY / window.innerHeight - 0.5) * 2;
      p.px = e.clientX; p.py = e.clientY; moved = true;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { stop?.(); size.disconnect(); window.removeEventListener("pointermove", onMove); };
  }, [strength, calm, tone]);

  return <><canvas ref={city} className="nx-scene" aria-hidden="true" /><canvas ref={lights} className="nx-scene" aria-hidden="true" /></>;
}
