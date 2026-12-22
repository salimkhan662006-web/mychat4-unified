// IM-5b: routes between distant files (INT-R). A route is 3 to 6 files where every neighbour pair is
// joined by a line. The server finds, pins and stores them; the helpers here only read what it sent.

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// Puts today's lines under a route's steps. The graph's own list of lines is always the newest one, so a
// route turns "broken" (or whole again) the moment a line is deleted, drawn or re-scanned.
export function withLines(route, lines) {
  const byPair = new Map(lines.map((l) => [pairKey(l.a_id, l.b_id), l]));
  const steps = route.files.slice(1).map((f, i) => {
    const l = byPair.get(pairKey(route.files[i].id, f.id));
    return l ? { line_id: l.id, kind: l.kind, label: l.label || "" } : null;
  });
  return { ...route, steps, broken: steps.some((s) => !s) };
}

export function stepText(step) {
  if (!step) return "not connected any more";
  if (step.label) return step.label;
  return step.kind === "a" ? "AI line" : "your line";
}

// The same files in the same or the opposite order count as the same route, as on the server.
export function sameRoute(a, b) {
  const x = a.files.map((f) => f.id);
  const y = b.files.map((f) => f.id);
  if (x.length !== y.length) return false;
  return x.every((id, i) => id === y[i]) || x.every((id, i) => id === y[y.length - 1 - i]);
}

// What the graph lights up for one route: its files and the lines between them.
export function routeLight(route) {
  return {
    files: new Set(route.files.map((f) => f.id)),
    lines: new Set(route.steps.filter(Boolean).map((s) => s.line_id)),
  };
}

// An answer that followed pinned routes also lights up the lines and the files between on those routes.
// A route that was deleted or is broken since then adds nothing.
export function spotlightWithRoutes(spotlight, routes) {
  if (!spotlight?.routes?.size) return spotlight;
  const lineIds = new Set(spotlight.lineIds);
  const passIds = new Set();
  for (const r of routes) {
    if (!spotlight.routes.has(r.id) || r.broken) continue;
    r.files.forEach((f) => passIds.add(f.id));
    r.steps.forEach((s) => lineIds.add(s.line_id));
  }
  return { ...spotlight, lineIds, passIds };
}

// ---- Learning from use: proposals the server made from the files your answers cite together ----
export const USE_LABEL = "often used together"; // the label of a line drawn from a proposal

export const proposalKey = (p) => pairKey(p.a_id, p.b_id);

// Proposals that still make sense for what is on screen now: gone once the two files have a line or share a
// pinned route; a suggested route that lost a line becomes a suggested line.
export function liveProposals(proposals, lines, routes) {
  const joined = new Set(lines.map((l) => pairKey(l.a_id, l.b_id)));
  const pinned = routes.filter((r) => !r.broken).map((r) => new Set(r.files.map((f) => f.id)));
  return proposals
    .filter((p) => !joined.has(proposalKey(p)) && !pinned.some((r) => r.has(p.a_id) && r.has(p.b_id)))
    .map((p) => {
      if (p.kind !== "route") return p;
      const route = withLines(p.route, lines);
      return route.broken ? { ...p, kind: "line", route: null } : { ...p, route };
    });
}

export function fileUseText(u) {
  if (!u) return "";
  const cited = u.cited ? ` · cited in ${u.cited} answer${u.cited === 1 ? "" : "s"}` : "";
  return u.idle ? `${cited} · not used in 30 days` : cited;
}
