// Exodus: files with lines that look sensitive, waiting for the person: hide the lines, or leave the file out.
// Used for uploads (BoxFiles.jsx) and for files from a connected repository (BoxRepo.jsx).
// items: [{ name, flags: [{ line, label }], count, canHide, reason }]. Nothing of these files is stored.
import { TriangleAlert } from "lucide-react";
import Icon from "./Icon";

const FLAGS_SHOWN = 6;

export default function FlagList({ items, busy, onHide, onLeaveOut }) {
  if (!items.length) return null;
  const canHideAll = items.filter((x) => x.canHide);
  return (
    <div className="bx-flags">
      <div className="bx-flags-title" role="status">
        <Icon icon={TriangleAlert} size={15} />
        {items.length === 1 ? "1 file is waiting for you" : `${items.length} files are waiting for you`}
      </div>
      <div className="bx-flags-note">
        Some lines look like a password, a key or a personal detail. Nothing was saved, and the AI has not seen
        {items.length === 1 ? " it" : " them"}. Hiding a line puts "[line hidden by Exodus]" in its place.
      </div>
      {items.map((x, i) => (
        <div key={i} className="bx-flag">
          <div className="bx-flag-text">
            <div className="bx-flag-name">{x.name}</div>
            {x.flags.slice(0, FLAGS_SHOWN).map((f) => <div key={f.line} className="bx-flag-line">Line {f.line}: {f.label}</div>)}
            {x.count > FLAGS_SHOWN && <div className="bx-flag-line">and {x.count - Math.min(FLAGS_SHOWN, x.flags.length)} more</div>}
            {!x.canHide && x.reason && <div className="bx-flag-line">{x.reason}</div>}
          </div>
          <div className="bx-flag-actions">
            {x.canHide && (
              <button type="button" className="bx-btn primary small" disabled={busy} onClick={() => onHide([x])}>
                {x.count === 1 ? "Hide the line" : `Hide the ${x.count} lines`}
              </button>
            )}
            <button type="button" className="bx-btn ghost small" disabled={busy} onClick={() => onLeaveOut([x])}>Leave out</button>
          </div>
        </div>
      ))}
      {items.length > 1 && (
        <div className="bx-flag-actions all">
          {canHideAll.length > 1 && (
            <button type="button" className="bx-btn ghost small" disabled={busy} onClick={() => onHide(canHideAll)}>
              Hide the lines in {canHideAll.length === items.length ? "all" : "these"} {canHideAll.length} files
            </button>
          )}
          <button type="button" className="bx-btn ghost small" disabled={busy} onClick={() => onLeaveOut(items)}>Leave all out</button>
        </div>
      )}
    </div>
  );
}
