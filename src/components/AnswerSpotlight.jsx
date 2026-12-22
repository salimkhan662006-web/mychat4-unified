// IM-5a: the banner on the graph (or phone map) opened from "Show in graph" under an answer.
// It names the files the answer used, with their part numbers and how they got in, says when a file has
// since left the workforce, and offers "Back to the answer" and "Clear".
import { ArrowLeft, X } from "lucide-react";
import Icon from "./Icon";

export default function AnswerSpotlight({ spotlight, files, onClear, onBackToAnswer }) {
  const present = new Set(files.map((f) => f.id));
  const used = [...spotlight.files.values()];
  const shown = used.filter((f) => present.has(f.id));
  const gone = used.length - shown.length;
  const lines = spotlight.lineIds.size;
  const routes = [...(spotlight.routes?.values() || [])];
  return (
    <div className="bx-spot" role="status">
      <div className="bx-spot-head">
        <span className="bx-spot-title">
          Lit up: what one answer used · {shown.length} {shown.length === 1 ? "file" : "files"}
          {lines > 0 ? ` · ${lines} ${lines === 1 ? "line" : "lines"} followed` : ""}
          {routes.length > 0 ? ` · ${routes.length === 1 ? "route" : "routes"} ${routes.map((n) => `“${n}”`).join(", ")}` : ""}
        </span>
        <span className="bx-spot-actions">
          {onBackToAnswer && (
            <button type="button" className="bx-btn small ghost" onClick={onBackToAnswer}>
              <Icon icon={ArrowLeft} size={12} /> Back to the answer
            </button>
          )}
          {onClear && (
            <button type="button" className="bx-btn small ghost" onClick={onClear} title="Show the graph normally">
              <Icon icon={X} size={12} /> Clear
            </button>
          )}
        </span>
      </div>
      <div className="bx-spot-files">
        {shown.map((f) => (
          <span key={f.id} className={`bx-spot-chip ${f.cited ? "cited" : ""}`}
            title={`${[...f.ways].join(", ")}${f.cited ? " · cited in the answer" : ""}`}>
            {f.name} <span className="bx-row-meta">{f.parts.length === 1 ? `part ${f.parts[0]}` : `parts ${f.parts.join(", ")}`}</span>
          </span>
        ))}
        {gone > 0 && (
          <span className="bx-spot-gone">{gone === 1 ? "1 file is" : `${gone} files are`} no longer in this workforce.</span>
        )}
      </div>
    </div>
  );
}
