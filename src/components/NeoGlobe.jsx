// NeoXA: a slowly turning globe with three orbits, faint, behind the lists of a panel (workforces, chats, settings).
import { useEffect, useRef } from "react";
import { useAppearance } from "../AppearanceContext";
import { useLook } from "../useLook";
import { fit, inks, rgba, runLoop } from "./neoDraw";

const ORBITS = [
  { rx: 1.48, rz: 1.38, tx: 0.42, tz: -0.22, speed: 0.5, phase: 0.3 },
  { rx: 1.24, rz: 1.56, tx: -0.78, tz: 0.56, speed: -0.4, phase: 2.1, dashed: true },
  { rx: 1.72, rz: 1.62, tx: 1.28, tz: 0.14, speed: 0.3, phase: 4.4 },
];

function onOrbit(o, a) {
  const x0 = Math.cos(a) * o.rx, z0 = Math.sin(a) * o.rz;
  const y = -z0 * Math.sin(o.tx);
  return [x0 * Math.cos(o.tz) - y * Math.sin(o.tz), x0 * Math.sin(o.tz) + y * Math.cos(o.tz), z0 * Math.cos(o.tx)];
}

function paint({ ctx, w, h }, c, t) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.25;
  const ry = 0.52 + t * 0.16, rx = 0.34;
  const place = ([x, y, z]) => {
    const x1 = x * Math.cos(ry) - z * Math.sin(ry), z1 = x * Math.sin(ry) + z * Math.cos(ry);
    const y2 = y * Math.cos(rx) - z1 * Math.sin(rx), z2 = y * Math.sin(rx) + z1 * Math.cos(rx);
    const near = 4.2 / (4.7 + z2);
    return { x: cx + x1 * r * near, y: cy + y2 * r * near, z: z2 };
  };
  // draws the part of a ring that is in front of (or behind) the middle
  const ring = (at, steps, shown, alpha, width) => {
    ctx.beginPath();
    let on = false;
    for (let s = 0; s <= steps; s++) {
      const q = place(at((s / steps) * Math.PI * 2));
      if (!shown(q.z)) { on = false; continue; }
      if (on) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
      on = true;
    }
    ctx.strokeStyle = rgba(c.ink, alpha); ctx.lineWidth = width; ctx.stroke();
  };
  const orbits = (front) => ORBITS.forEach((o) => {
    ctx.setLineDash(o.dashed ? [3, 5] : []);
    ring((a) => onOrbit(o, a), 90, (z) => (z < 0) === front, front ? 0.6 : 0.22, 1);
    ctx.setLineDash([]);
  });

  orbits(false);
  const ball = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.32, r * 0.08, cx, cy, r * 1.05);
  ball.addColorStop(0, rgba(c.glow, 0.5));
  ball.addColorStop(0.5, rgba(c.glow, 0.2));
  ball.addColorStop(1, rgba(c.wallFoot, 0.9));
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fillStyle = ball; ctx.fill();
  ctx.strokeStyle = rgba(c.ink, 0.5); ctx.lineWidth = 1; ctx.stroke();
  ctx.save();
  ctx.clip();
  for (const y of [-0.55, 0, 0.55]) ring((a) => [Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)], 48, (z) => z < 0.08, y ? 0.22 : 0.45, 0.7);
  for (let i = 0; i < 6; i++) { const f = (i / 6) * Math.PI; ring((a) => [Math.sin(a) * Math.cos(f), Math.cos(a), Math.sin(a) * Math.sin(f)], 48, (z) => z < 0.08, 0.22, 0.7); }
  ctx.restore();
  orbits(true);

  ORBITS.forEach((o, i) => {
    const q = place(onOrbit(o, o.phase + t * o.speed));
    if (q.z >= 0 && Math.hypot(q.x - cx, q.y - cy) < r) return; // behind the ball
    ctx.beginPath(); ctx.arc(q.x, q.y, 2.6, 0, 6.29); ctx.fillStyle = rgba(i === 1 ? c.warm : c.ink, 1); ctx.fill();
  });
}

function Globe() {
  const ref = useRef(null);
  const { settings } = useAppearance();
  const calm = settings.wallOpacity <= 0.2;
  useEffect(() => {
    let space, stop;
    const colours = inks();
    const size = new ResizeObserver(() => {
      stop?.();
      space = fit(ref.current);
      if (space.w) stop = runLoop((t) => paint(space, colours, t), { fps: 24, still: calm });
    });
    size.observe(ref.current);
    return () => { stop?.(); size.disconnect(); };
  }, [calm, settings.neoTone]);
  return <canvas ref={ref} className="nx-globe" aria-hidden="true" />;
}

export default function NeoGlobe() {
  return useLook() === "neoxa" ? <Globe /> : null;
}
