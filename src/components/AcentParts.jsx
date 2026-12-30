// AcentXE: the drawings its tiles are made of. Every one shows numbers the app really has.
import { linkMark } from "../linkMarks";

const SIDE = 13, STEP = 17;

// One square per thing. More than 300 things: 100 squares, each a hundredth of all.
export function Units({ total, on, off = 0, per = 20, label }) {
  const scale = total > 300 ? 100 / total : 1;
  const all = Math.round(total * scale);
  const part = (n) => (n > 0 ? Math.max(1, Math.round(n * scale)) : 0);
  const lit = part(on), never = part(off);
  const w = Math.min(per, all) * STEP - (STEP - SIDE), h = Math.ceil(all / per) * STEP - (STEP - SIDE);
  return (
    <svg className="ax-units" role="img" aria-label={label} viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
      {Array.from({ length: all }, (_, i) => {
        const x = (i % per) * STEP, y = Math.floor(i / per) * STEP;
        const kind = i < lit ? "on" : i < lit + never ? "off" : "";
        return (
          <g key={i} className={kind}>
            <rect x={x + 0.75} y={y + 0.75} width={SIDE - 1.5} height={SIDE - 1.5} />
            {kind === "off" && <path d={`M${x + 2} ${y + SIDE - 2}L${x + SIDE - 2} ${y + 2}`} />}
          </g>
        );
      })}
    </svg>
  );
}

export function Bar({ part, total, children }) {
  const w = total > 0 ? Math.min(100, (part / total) * 100) : 0;
  return <span className="ax-bar"><i style={{ width: `${part > 0 ? Math.max(w, 0.8) : 0}%` }}>{children}</i></span>;
}

// The links of an answer: one piece of the ring for each link, coloured once it is checked.
export function LinkRing({ links, results }) {
  const R = 40, round = 2 * Math.PI * R, gap = links.length > 1 ? 4 : 0;
  const piece = round / links.length;
  const tones = links.map((u) => (results.has(u) ? linkMark(results.get(u)).tone : "wait"));
  const opens = tones.filter((t) => t === "good").length;
  const checked = results.size > 0;
  return (
    <svg className="ax-ring" viewBox="0 0 100 100" role="img" aria-label={checked ? `${opens} of ${links.length} links open` : `${links.length} links, not checked`}>
      {tones.map((t, i) => (
        <circle key={i} className={t} cx="50" cy="50" r={R} strokeDasharray={`${Math.max(piece - gap, 1)} ${round}`} strokeDashoffset={-i * piece} />
      ))}
      <text x="50" y="59">{checked ? `${opens}/${links.length}` : links.length}</text>
    </svg>
  );
}

const LEVELS = [["low", "Low"], ["mid", "Mid"], ["high", "High"], ["max", "Max"]];

// "Where it comes from" and "Which AI", under an answer. `used` is the one of `sources` that was used.
export function AcentFacts({ sources, used, note, provider, models, regenerated, children }) {
  if (!provider) return children ? <div className="ax-row">{children}</div> : null;
  const [id, named] = provider.split(" · ");
  const model = (models || []).find((m) => m.id === id);
  const level = named || (model?.thinking?.includes("low") ? "low" : ""); // "low" is not written down with an answer
  const at = LEVELS.findIndex(([l]) => l === level);
  return (
    <div className="ax-row">
      {children}
      <section className="ax-tile m">
        <div className="ax-head"><h3>Where it comes from</h3></div>
        <ul className="ax-sources">
          {sources.map((s) => <li key={s} className={s === used ? "on" : ""}>{s}{s === used && <span className="sr-only"> (used)</span>}</li>)}
        </ul>
        <p>{note}</p>
      </section>
      <section className="ax-tile o">
        <div className="ax-head"><h3>Which AI</h3></div>
        <b>{model?.label || id}</b>
        {at >= 0 && (
          <div className="ax-levels" role="img" aria-label={`Thinking: ${LEVELS[at][1]}`}>
            {LEVELS.map(([l, word], i) => <span key={l} className={i === at ? "on" : ""}><i />{word}</span>)}
          </div>
        )}
        {regenerated && <p>Asked again.</p>}
      </section>
    </div>
  );
}

// The versions of a canvas as columns: as high as the text is long. A click opens one.
export function AcentVersions({ versions, shown, waiting, disabled, onOpen }) {
  const last = versions.slice(0, 10).reverse();
  const most = Math.max(1, waiting || 0, ...last.map((v) => v.char_count));
  const high = (n) => ({ height: `${Math.max(4, Math.round((n / most) * 56))}px` });
  const who = (v) => (v.source === "ai" ? "AI" : v.source === "restore" ? "Back" : v.source === "open" ? "Start" : "You");
  return (
    <section className="ax-tile o ax-versions">
      <div className="ax-head"><h3>Versions, by size</h3><span className="ax-soft">In characters</span></div>
      <div className="ax-columns">
        {last.map((v) => (
          <button key={v.n} type="button" className={`btn-bare ${v.source === "ai" ? "ai" : ""}`} aria-current={!waiting && v.n === shown ? "true" : undefined} disabled={disabled} title={`Open version ${v.n}`} onClick={() => onOpen(v.n)}>
            <span>{v.char_count.toLocaleString()}</span><i style={high(v.char_count)} /><b>{v.n}, {who(v)}</b>
          </button>
        ))}
        {waiting > 0 && <div className="wait"><span>{waiting.toLocaleString()}</span><i style={high(waiting)} /><b>Waits for you</b></div>}
      </div>
    </section>
  );
}

const SIZES = { small: 20, medium: 28, large: 38 };
const ROWS = { compact: [12, 20, 28, 36], comfortable: [8, 20, 32, 44], wide: [14, 26, 38], narrow: [14, 26, 38] };
const STRENGTH = { calm: 0.3, balanced: 0.6, vivid: 1 };

// What a choice in Look does, as a small picture
export function ChoicePicture({ id }) {
  if (SIZES[id]) return <span className="ax-pic" aria-hidden="true" style={{ fontSize: SIZES[id] }}>Aa</span>;
  const [a, b] = id === "narrow" ? [18, 46] : [4, 60];
  return (
    <span className="ax-pic" aria-hidden="true">
      <svg width="64" height="52" viewBox="0 0 64 52">
        {ROWS[id]
          ? ROWS[id].map((y) => <path key={y} className="line" d={`M${a} ${y}H${b}`} />)
          : ["y", "m", "b"].map((c, i) => <path key={c} className={c} opacity={STRENGTH[id]} d={`M0 ${14 + i * 12}Q16 ${2 + i * 12} 32 ${14 + i * 12}T64 ${14 + i * 12}V${26 + i * 12}Q48 ${38 + i * 12} 32 ${26 + i * 12}T0 ${26 + i * 12}Z`} />)}
      </svg>
    </span>
  );
}
