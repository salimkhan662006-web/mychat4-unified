// NeoXA: the "Access record" beside a workforce: what the AI can read, what it never gets, and the files as a small map.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Waypoints } from "lucide-react";
import Icon from "./Icon";
import { listBoxFiles, listBoxLines } from "../api";

const MAP_FILES = 24; // more than this is only readable in the big graph
const W = 270, H = 170;

function SmallMap({ files, lines }) {
  const spot = new Map(files.map((f, i) => {
    const a = (i / files.length) * 2 * Math.PI - Math.PI / 2;
    const r = i % 2 ? 0.72 : 1;
    return [f.id, [W / 2 + Math.cos(a) * (W / 2 - 22) * r, H / 2 + Math.sin(a) * (H / 2 - 18) * r]];
  }));
  const drawn = lines.filter((l) => spot.has(l.a_id) && spot.has(l.b_id));
  return (
    <svg className="nx-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${files.length} files and ${drawn.length} lines between them`}>
      {drawn.map((l) => {
        const [x1, y1] = spot.get(l.a_id), [x2, y2] = spot.get(l.b_id);
        return <line key={l.id} className={l.kind === "u" ? "yours" : ""} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
      {files.map((f) => {
        const [x, y] = spot.get(f.id);
        return <rect key={f.id} className={f.ai_off ? "off" : ""} x={x - 5} y={y - 5} width="10" height="10"><title>{f.filename}</title></rect>;
      })}
    </svg>
  );
}

export default function NeoAccess({ host, boxId, version, notes, maxNotes, onOpenMap }) {
  const [got, setGot] = useState(null); // { box, files, lines }
  useEffect(() => {
    let left = false;
    Promise.all([listBoxFiles(boxId), listBoxLines(boxId).catch(() => ({ lines: [] }))])
      .then(([f, l]) => !left && setGot({ box: boxId, files: f.files || [], lines: l.lines || [] }))
      .catch((err) => console.warn("Access record unavailable (non-fatal):", err.message)); // the files tab shows the error itself
    return () => { left = true; };
  }, [boxId, version]);

  const { files, lines } = got?.box === boxId ? got : { files: null, lines: [] };
  const off = (files || []).filter((f) => f.ai_off).length;
  const hidden = (files || []).filter((f) => !f.ai_off).reduce((sum, f) => sum + (f.hidden_lines || 0), 0);
  const count = (n) => `${n} file${n === 1 ? "" : "s"}`;
  return createPortal(
    <>
      <h2>Access record</h2>
      <dl className="nx-facts">
        {files && (
          <>
            <div><dt>AI can read</dt><dd className="good">{count(files.length - off)}</dd></div>
            <div><dt>Never sent</dt><dd className={off ? "warn" : ""}>{count(off)}</dd></div>
            <div><dt>Hidden lines</dt><dd>{hidden}</dd></div>
          </>
        )}
        <div><dt>Notes</dt><dd>{notes} of {maxNotes}</dd></div>
      </dl>
      {files?.length >= 2 && files.length <= MAP_FILES && (
        <>
          <h2>Map</h2>
          <SmallMap files={files} lines={lines} />
          <div className="nx-legend"><span className="yours">Your line</span><span>Found by AI</span></div>
        </>
      )}
      <span className="nx-gap" />
      {files?.length >= 2 && <button type="button" className="bx-btn ghost" onClick={onOpenMap}><Icon icon={Waypoints} size={16} />Open the map</button>}
    </>,
    host
  );
}
