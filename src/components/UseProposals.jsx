// IM-5b: what the app learned from use. Two files used together in several answers
// (the answer cited both, or the question named both), with no line between
// them: approve to draw your line, or to pin the route that already joins them. Dismiss = never ask again.
// Nothing changes until you press a button. Used by the Lines card, the graph's Proposals panel and the phone map.
import { useState } from "react";
import { proposalKey } from "../routeKinds";
import RoutePath from "./RoutePath";

export default function UseProposals({ proposals, onApprove, onDismiss, onHover }) {
  const [busyKey, setBusyKey] = useState(null);

  async function run(p, action) {
    if (busyKey) return;
    setBusyKey(proposalKey(p));
    if (onHover) onHover(null); // the row may go away without a "mouse left" event
    try {
      await action();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="bx-props">
      {proposals.map((p) => {
        const busy = busyKey === proposalKey(p);
        return (
          <div key={proposalKey(p)} className="bx-prop bx-use-prop"
            onMouseEnter={() => onHover && onHover(p)} onMouseLeave={() => onHover && onHover(null)}>
            <div className="bx-row-title">{p.a_name} ↔ {p.b_name}</div>
            <div className="bx-row-meta">Proposed by use · used together in {p.answers} answers</div>
            {p.kind === "route" && (
              <>
                <div className="bx-use-why">A route already joins them. Pin it and chat can follow it:</div>
                <RoutePath route={p.route} />
              </>
            )}
            <div className="bx-prop-actions">
              {p.kind === "route" && (
                <button type="button" className="bx-btn primary small" disabled={!!busyKey} onClick={() => run(p, () => onApprove(p, "route"))}>
                  {busy ? "…" : "Pin route"}
                </button>
              )}
              <button type="button" className={`bx-btn small ${p.kind === "route" ? "ghost" : "primary"}`} disabled={!!busyKey}
                onClick={() => run(p, () => onApprove(p, "line"))}>
                {p.kind === "route" ? "Draw a line instead" : busy ? "…" : "Draw line"}
              </button>
              <button type="button" className="bx-btn danger small" disabled={!!busyKey} onClick={() => run(p, () => onDismiss(p))}>Dismiss</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
