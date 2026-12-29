// Canvas C2: shows the canvas as a running page, with its console.
// The code runs in CanvasFrame.jsx, never on this site. Everything it sends back is untrusted: it is shown as plain
// text, cut to size, and a page that sends too much is stopped. Stop = the frame is taken away.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight, RotateCw, Square } from "lucide-react";
import Icon from "./Icon";
import CanvasFrame from "./CanvasFrame";

const MAX_LINES = 200;
const MAX_TEXT = 2000;
const LEVELS = ["log", "warn", "error"];

// Only what the console expects, whatever the frame sends.
function cleanLines(data) {
  if (!Array.isArray(data.lines)) return [];
  const lines = data.lines.slice(0, 100).map((l) => ({
    level: LEVELS.includes(l?.level) ? l.level : "log",
    text: typeof l?.text === "string" ? l.text.slice(0, MAX_TEXT) : "",
    line: Number.isInteger(l?.line) && l.line > 0 ? l.line : 0,
  }));
  if (Number.isInteger(data.dropped) && data.dropped > 0) {
    lines.push({ level: "warn", text: `${data.dropped.toLocaleString()} more messages were left out.`, line: 0 });
  }
  return lines;
}

const WHY = {
  stopped: "Stopped.",
  silent: "The preview address did not answer. Check your connection. A blocker in your browser can also stop it.",
  flood: "Stopped, because the page sent too many messages.",
  circle: "Stopped, because the page kept reloading itself.",
  unsaved: "Your newest text isn't saved yet. If this page hangs the browser, that text would be lost.",
};

// `onFix` (canvas C3) sends one error to the AI, only when the person presses its button. Not there = not possible now.
// `bar` is the place in the row of Preview and Code where the buttons go.
// `prepare` saves first and answers true when everything is stored; `getText` gives the text to run.
export default function CanvasPreview({ prepare, getText, full, bar, onGoToLine, onFix }) {
  const [run, setRun] = useState(null); // { id, first }
  const [phase, setPhase] = useState("starting"); // starting | running | one of WHY
  const [lines, setLines] = useState([]);
  const [opened, setOpened] = useState(null); // the person's choice; until then the console opens by itself at an error
  const [narrow, setNarrow] = useState(false);
  const seqRef = useRef(0);
  const listRef = useRef(null);
  const callsRef = useRef({ prepare, getText });
  useEffect(() => {
    callsRef.current = { prepare, getText };
  });

  const begin = useCallback(async (anyway) => {
    const seq = ++seqRef.current;
    const saved = anyway || (await callsRef.current.prepare());
    if (seq !== seqRef.current) return;
    if (!saved) return setPhase("unsaved");
    setLines([]);
    setPhase("starting");
    setRun({ id: seq, first: { type: "run", html: callsRef.current.getText() } });
  }, []);

  useEffect(() => {
    const first = setTimeout(() => begin(false), 0);
    return () => {
      clearTimeout(first);
      seqRef.current += 1;
    };
  }, [begin]);

  const onMessage = useCallback((data) => {
    if (data.type === "log") setLines((have) => [...have, ...cleanLines(data)].slice(-MAX_LINES));
    else if (data.type === "clear") setLines([]);
  }, []);
  const onPhase = useCallback((next) => {
    setPhase(next);
    if (next !== "running") setRun(null);
  }, []);

  function stop() {
    seqRef.current += 1;
    onPhase("stopped");
  }

  const errors = lines.filter((l) => l.level === "error").length;
  const open = opened ?? errors > 0;
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [lines, open]);

  const count = lines.length === 1 ? "1 message" : `${lines.length} messages`;
  return (
    <div className="cv-preview">
      {bar && createPortal(<>
        {!full && (
          <div className="cv-tabs" role="group" aria-label="Width of the preview">
            <button type="button" className={`cv-btn ${narrow ? "" : "on"}`} aria-pressed={!narrow} onClick={() => setNarrow(false)}>Full</button>
            <button type="button" className={`cv-btn ${narrow ? "on" : ""}`} aria-pressed={narrow} onClick={() => setNarrow(true)}>Phone</button>
          </div>
        )}
        <button type="button" className="cv-btn" title={run ? "Reload the preview" : "Run the preview"} aria-label={run ? "Reload the preview" : "Run the preview"} onClick={() => begin(false)}><Icon icon={RotateCw} size={13} />{!full && (run ? " Reload" : " Run")}</button>
        {run && <button type="button" className="cv-btn" aria-label="Stop the preview" title="Stop the preview" onClick={stop}><Icon icon={Square} size={12} /></button>}
      </>, bar)}

      <div className="cv-stage">
        {run ? (
          <CanvasFrame key={run.id} first={run.first} className={`cv-frame ${narrow && !full ? "narrow" : ""}`} onMessage={onMessage} onPhase={onPhase} />
        ) : (
          <div className="cv-empty">
            <p role="status">{WHY[phase] || "Starting the preview…"}</p>
            {phase === "unsaved" && <button type="button" className="cv-btn" onClick={() => begin(true)}>Run it anyway</button>}
          </div>
        )}
      </div>

      <div className="cv-console">
        <button type="button" className="cv-console-head" aria-expanded={open} onClick={() => setOpened(!open)}>
          <Icon icon={open ? ChevronDown : ChevronRight} size={13} />
          <span>Console · {count}</span>
          {errors > 0 && <span className="cv-errors">{errors === 1 ? "1 error" : `${errors} errors`}</span>}
        </button>
        {open && (
          <div className="cv-lines" ref={listRef}>
            {lines.map((l, i) => (
              <div key={i} className={`cv-line ${l.level}`}>
                <span>{l.text}</span>
                {l.level === "error" && onFix && <button type="button" title="Sends this error message and the canvas to the AI" onClick={() => onFix(l)}>Ask the AI to fix it</button>}
                {l.line > 0 && <button type="button" onClick={() => onGoToLine(l.line)}>line {l.line}</button>}
              </div>
            ))}
            {!lines.length && <div className="cv-line quiet">Messages and errors of the page appear here.</div>}
          </div>
        )}
      </div>
    </div>
  );
}
