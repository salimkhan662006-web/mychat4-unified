// What the two moving pictures of NeoXA share (NeoScene.jsx, NeoGlobe.jsx).

// Calls draw(seconds) again and again, at most `fps` times a second. Stops while the page is hidden, and draws a single
// still picture where the person asked for less motion or `still` is set. Returns how to stop it.
export function runLoop(draw, { fps = 30, still = false } = {}) {
  const less = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let last = 0;
  const step = (now) => {
    frame = requestAnimationFrame(step);
    if (now - last < 1000 / fps - 3) return;
    last = now;
    draw(now / 1000);
  };
  const start = () => {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    if (still || less.matches) draw(20);
    else frame = requestAnimationFrame(step);
  };
  start();
  document.addEventListener("visibilitychange", start);
  less.addEventListener("change", start);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", start);
    less.removeEventListener("change", start);
  };
}

// Fits the canvas to the space it has; returns the drawing context, its width and its height.
export function fit(canvas) {
  const sharp = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
  return { ctx, w, h };
}

// Numbers that look random but are the same every time, so the city never changes its shape.
export function numbers(seed) {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

// The colours of the pictures as "r g b": lines and warm light. From tokens.css.
export const inks = () => {
  const css = getComputedStyle(document.documentElement);
  const at = (name) => css.getPropertyValue(name).trim();
  return { ink: at("--scene-ink"), warm: at("--scene-warm"), glow: at("--scene-glow"), wallTop: at("--scene-wall-top"), wallFoot: at("--scene-wall-foot"), deck: at("--scene-deck") };
};
export const rgba = (rgb, a) => `rgb(${rgb} / ${Math.min(1, a).toFixed(3)})`;
