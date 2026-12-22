// IM-5b: the routes of a workforce. Used by the desktop graph (Routes menu) and by the phone map (Routes tab).
// Pinned routes: the path with the line under each step, Rename, Delete. "Broken" means one of its lines is gone.
// Find a route: pick two files, the app searches the lines (no AI call) and shows up to three ways to pin.
// Pinning a route is the permission for chat to follow it, also over AI lines.
import { useEffect, useRef, useState } from "react";
import { sameRoute, stepText, withLines } from "../routeKinds";

function Path({ route, onOpenFile }) {
  return (
    <ol className="bx-route-path">
      {route.files.map((f, i) => (
        <li key={f.id}>
          {onOpenFile ? (
            <button type="button" className="bx-route-file" onClick={() => onOpenFile(f.id)}>{f.filename}</button>
          ) : (
            <span className="bx-route-file">{f.filename}</span>
          )}
          {i < route.steps.length && (
            <span className={`bx-route-step ${route.steps[i] ? "" : "gone"}`}>{stepText(route.steps[i])}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

export default function RoutesPanel({
  routes,             // pinned routes, already matched with today's lines
  limits,
  files,
  lines,
  onFind,             // (aId, bId) -> { routes, direct } or null when it failed
  onPin,              // (fileIds) -> true when it worked
  onRename,           // (id, name) -> true when it worked
  onDelete,
  onHover,            // desktop: light up a route while the pointer is on it (null = stop)
  shownId = null,     // desktop: the route that stays lit
  onShow,             // desktop: keep a route lit, or stop
  onOpenFile,         // phone: open this file in the map
}) {
  const [renamingId, setRenamingId] = useState(null);
  const [draft, setDraft] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [found, setFound] = useState(null); // { routes, direct } of the last search
  const [busy, setBusy] = useState(false);
  const searchNo = useRef(0);
  const findRef = useRef(null);

  const max = limits?.max_routes ?? 0;
  const full = routes.length >= max;
  const sorted = [...files].sort((a, b) => a.filename.localeCompare(b.filename));

  // Leaving the panel stops the hover light.
  useEffect(() => () => onHover && onHover(null), []);

  async function search(a, b) {
    const no = ++searchNo.current;
    setBusy(true);
    setFound(null);
    if (onHover) onHover(null);
    const r = await onFind(a, b);
    if (no !== searchNo.current) return; // another search or another file was picked meanwhile
    setBusy(false);
    setFound(r);
  }

  function pick(set, value) {
    searchNo.current += 1;
    setBusy(false);
    setFound(null);
    if (onHover) onHover(null);
    set(value);
  }

  function findAgain(route) {
    const a = route.files[0].id;
    const b = route.files[route.files.length - 1].id;
    setFrom(a);
    setTo(b);
    search(a, b);
    findRef.current?.scrollIntoView({ block: "nearest" });
  }

  async function saveName(id) {
    const name = draft.trim();
    if (name && (await onRename(id, name))) setRenamingId(null);
  }

  const hover = (route) => (onHover ? { onMouseEnter: () => onHover(route), onMouseLeave: () => onHover(null) } : {});
  const results = (found?.routes || []).map((r) => withLines(r, lines));

  return (
    <div className="bx-routes">
      <div className="bx-section-label">
        Pinned routes <span className="bx-counter-inline">{routes.length} / {max}</span>
      </div>
      {routes.length === 0 && (
        <div className="bx-muted">
          None yet. Find a route below and pin it. When a question matches one file on a pinned route, chat can also
          use the route's other files.
        </div>
      )}
      {routes.map((r) => (
        <div key={r.id} className={`bx-route ${r.broken ? "broken" : ""} ${shownId === r.id ? "shown" : ""}`} {...hover(r)}>
          {renamingId === r.id ? (
            <>
              <input
                className="bx-input"
                value={draft}
                maxLength={limits?.max_name_chars ?? 60}
                autoFocus
                aria-label="Route name"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveName(r.id);
                }}
              />
              <div className="bx-save-row" style={{ marginTop: 8 }}>
                <button type="button" className="bx-btn primary small" disabled={!draft.trim()} onClick={() => saveName(r.id)}>Save</button>
                <button type="button" className="bx-btn ghost small" onClick={() => setRenamingId(null)}>Cancel</button>
              </div>
            </>
          ) : (
            <div className="bx-route-head">
              <span className="bx-route-name">{r.name}</span>
              {r.broken && <span className="bx-badge">broken</span>}
            </div>
          )}
          <Path route={r} onOpenFile={onOpenFile} />
          {r.broken && (
            <div className="bx-route-note">Chat skips this route until its files are connected again.</div>
          )}
          {renamingId !== r.id && (
            <div className="bx-route-actions">
              {r.broken ? (
                <button type="button" className="bx-btn ghost small" onClick={() => findAgain(r)}>Find a new one</button>
              ) : (
                onShow && (
                  <button type="button" className="bx-btn ghost small" aria-pressed={shownId === r.id}
                    onClick={() => onShow(shownId === r.id ? null : r.id)}>
                    {shownId === r.id ? "Stop showing" : "Keep lit"}
                  </button>
                )
              )}
              <button type="button" className="bx-btn ghost small"
                onClick={() => {
                  setDraft(r.name);
                  setRenamingId(r.id);
                }}>
                Rename
              </button>
              <button type="button" className="bx-btn danger small" 
                onClick={() => {
                  if (onHover) onHover(null); // the row goes away without a "mouse left" event
                  onDelete(r.id);
                }}>
                Delete
              </button>
            </div>
          )}
        </div>
      ))}

      <div className="bx-section-label" ref={findRef}>Find a route</div>
      <select className="bx-select" aria-label="From file" value={from} onChange={(e) => pick(setFrom, e.target.value)}>
        <option value="">From: pick a file</option>
        {sorted.map((f) => <option key={f.id} value={f.id} disabled={f.id === to}>{f.filename}</option>)}
      </select>
      <select className="bx-select" aria-label="To file" value={to} onChange={(e) => pick(setTo, e.target.value)}>
        <option value="">To: pick a file</option>
        {sorted.map((f) => <option key={f.id} value={f.id} disabled={f.id === from}>{f.filename}</option>)}
      </select>
      <button type="button" className="bx-btn primary small bx-route-find" disabled={!from || !to || from === to || busy} onClick={() => search(from, to)}>
        {busy ? "Searching…" : "Find"}
      </button>

      <div aria-live="polite">
        {found && results.length === 0 && (
          <div className="bx-muted">
            {found.direct
              ? "These two files are already joined by a line of their own, and there is no other way between them."
              : "No route of up to 6 files joins these two. Drawing a line between two files on the way can open one."}
          </div>
        )}
        {found && results.length > 0 && found.direct && (
          <div className="bx-muted">These two files also have a line of their own.</div>
        )}
        {found && results.length > 0 && full && (
          <div className="bx-muted">This workforce holds {routes.length} of {max} pinned routes. Delete one to pin another.</div>
        )}
      </div>
      {results.map((r) => {
        const pinned = routes.some((p) => sameRoute(p, r));
        return (
          <div key={r.files.map((f) => f.id).join()} className="bx-route found" {...hover(r)}>
            <div className="bx-route-head">
              <span className="bx-route-name">{r.files.length} files</span>
              {pinned ? (
                <span className="bx-badge">pinned</span>
              ) : (
                <button type="button" className="bx-btn primary small" disabled={full || r.broken}
                  title="Let chat follow this route" onClick={() => onPin(r.files.map((f) => f.id))}>
                  Pin
                </button>
              )}
            </div>
            <Path route={r} onOpenFile={onOpenFile} />
          </div>
        );
      })}
    </div>
  );
}
