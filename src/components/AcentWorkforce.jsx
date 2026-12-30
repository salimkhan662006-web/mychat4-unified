// AcentXE: the tiles of the workforce pages.
import { Waypoints } from "lucide-react";
import Icon from "./Icon";
import { Bar, Units } from "./AcentParts";
import { baseName } from "../repoPick";
import { useBoxAccess } from "../useBoxAccess";
import { useIsMobile } from "../useIsMobile";

const short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : n);
const files_ = (n) => `${n} file${n === 1 ? "" : "s"}`;

// A part of a workforce: closed it shows what is inside, "action" opens the form.
export function PartTile({ title, action, tone = "", open, onToggle, peek, children }) {
  return (
    <section className={`ax-tile ${tone}`}>
      <div className="ax-head">
        <h2>{title}</h2>
        {action && <button type="button" className="btn-bare ax-act" aria-expanded={open} onClick={onToggle}>{open ? "Done" : action}</button>}
      </div>
      {open || !action ? children : peek}
    </section>
  );
}

function Room({ word, used, cap, children }) {
  return (
    <div className="ax-room">
      <div><b>{short(used)}</b> of {short(cap)}<span>{word}</span></div>
      {children}
    </div>
  );
}

// "Room in your account", under the list of workforces
export function RoomTile({ plan, count }) {
  const { caps, used = {} } = plan;
  return (
    <section className="ax-tile g">
      <div className="ax-head"><h2>Room in your account</h2>{caps.files <= 300 && <span className="ax-soft">One square is one workforce, or one file</span>}</div>
      <Room word="Workforces" used={count} cap={caps.boxes}><Units total={caps.boxes} on={count} per={50} label={`${count} of ${caps.boxes} workforces`} /></Room>
      {caps.files > 0 && used.files !== undefined && (
        <Room word="Files" used={used.files} cap={caps.files}><Units total={caps.files} on={used.files} per={50} label={`${used.files} of ${caps.files} files`} /></Room>
      )}
      {caps.chars > 0 && used.chars !== undefined && <Room word="Characters" used={used.chars} cap={caps.chars}><Bar part={used.chars} total={caps.chars} /></Room>}
    </section>
  );
}

const W = 520, FLOOR = 142, MAX_DOTS = 24, MAX_NAMES = 7;

// The files in a row, the lines between them as arcs
function Arcs({ files, lines }) {
  const x = new Map(files.map((f, i) => [f.id, 44 + (i * (W - 88)) / Math.max(1, files.length - 1)]));
  const drawn = lines.filter((l) => x.has(l.a_id) && x.has(l.b_id));
  const cut = (n) => (n.length > 11 ? `${n.slice(0, 10)}…` : n);
  return (
    <svg className="ax-arcs" viewBox={`0 0 ${W} ${files.length <= MAX_NAMES ? 176 : 156}`} role="img" aria-label={`${files_(files.length)} and ${drawn.length} lines between them`}>
      {drawn.map((l) => {
        const [a, b] = [x.get(l.a_id), x.get(l.b_id)].sort((p, q) => p - q);
        return <path key={l.id} className={l.kind !== "a" ? "yours" : ""} d={`M${a} ${FLOOR}A${(b - a) / 2} ${Math.min((b - a) / 2, FLOOR - 12)} 0 0 1 ${b} ${FLOOR}`} />;
      })}
      {files.map((f) => (
        <g key={f.id}>
          <circle className={f.ai_off ? "off" : ""} cx={x.get(f.id)} cy={FLOOR} r="7"><title>{f.filename}</title></circle>
          {files.length <= MAX_NAMES && <text x={x.get(f.id)} y={FLOOR + 27}>{cut(baseName(f.filename))}</text>}
        </g>
      ))}
    </svg>
  );
}

// "What the AI may see" and "How the files connect". children = the form for lines and groups, shown when `open`.
export function AccessTiles({ boxId, version, waiting, open, onToggle, onOpenMap, children }) {
  const { files, lines } = useBoxAccess(boxId, version);
  const isMobile = useIsMobile();
  const all = files || [];
  const size = (list) => list.reduce((sum, f) => sum + f.char_count, 0);
  const off = all.filter((f) => f.ai_off);
  const total = size(all);
  const never = total ? (off.length ? Math.max(1, Math.round((size(off) / total) * 100)) : 0) : 0;
  const yours = lines.filter((l) => l.kind !== "a").length;
  return (
    <>
      {total > 0 && (
        <section className="ax-tile g">
          <div className="ax-head"><h2>What the AI may see</h2></div>
          <div className="ax-see">
            <Units total={100} on={100 - never} off={never} label={`${100 - never} percent of the text can be read by the AI, ${never} percent is never sent`} />
            <div>
              <b>{100 - never}%</b>
              <span className="ax-key">AI can read, {files_(all.length - off.length)}</span>
              {off.length > 0 && <span className="ax-key off">Never sent, {files_(off.length)}</span>}
            </div>
          </div>
        </section>
      )}
      <section className="ax-tile o">
        <div className="ax-head">
          <h2>How the files connect</h2>
          {all.length >= 2 && <button type="button" className="btn-bare ax-act" onClick={onOpenMap}><Icon icon={Waypoints} size={16} />Open the {isMobile ? "map" : "graph"}</button>}
          <button type="button" className="btn-bare ax-act" aria-expanded={open} onClick={onToggle}>{open ? "Done" : "Lines and groups"}</button>
        </div>
        {all.length >= 2 && all.length <= MAX_DOTS && <Arcs files={all} lines={lines} />}
        {files && all.length < 2 && !open && <p>Add two files, and you can draw a line between them.</p>}
        {lines.length > 0 && <div className="ax-keys"><span className="ax-key yours">Your lines, {yours}</span><span className="ax-key">Found by AI, {lines.length - yours}</span></div>}
        {waiting > 0 && !open && <p><strong>{waiting} group proposal{waiting === 1 ? "" : "s"}</strong> waiting for your approval.</p>}
        {open && children}
      </section>
    </>
  );
}
