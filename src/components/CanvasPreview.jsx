// Canvas C2: shows the canvas as a running page, with its console.
// The code runs on PREVIEW_URL (canvas-preview/worker.js), never on this site, because the login is kept here.
// The frame has no origin, no network and no windows. Everything it sends back is untrusted: it is shown as plain
// text, cut to size, and a page that sends too much is stopped. Stop = the frame is taken away.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, RotateCw, Square } from "lucide-react";
import Icon from "./Icon";
import { PREVIEW_URL } from "../previewAddress";

const MAX_LINES = 200;
const MAX_TEXT = 2000;
const MAX_MESSAGES_A_SECOND = 60; // the preview page itself sends about 10
const MAX_RELOADS = 5; // a page may reload itself ("Play again"), but not in a circle
const ANSWER_TIME = 10000;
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

function Frame({ html, narrow, onLines, onClear, onPhase }) {
  const ref = useRef(null);

  useEffect(() => {
    const frame = ref.current;
    let port = null;
    let starts = 0;
    let count = 0;
    let since = 0;
    const wait = setTimeout(() => onPhase("silent"), ANSWER_TIME);

    function onPort({ data }) {
      const now = Date.now();
      if (now - since > 1000) {
        since = now;
        count = 0;
      }
      count += 1;
      if (count > MAX_MESSAGES_A_SECOND) return onPhase("flood");
      if (data?.type === "log") onLines(cleanLines(data));
      else if (data?.type === "clear") onClear();
    }

    // The frame says "ready" each time its page starts: once at first, and again when the page reloads itself.
    function onReady(e) {
      if (e.source !== frame.contentWindow || e.data?.type !== "canvas-preview-ready") return;
      clearTimeout(wait);
      starts += 1;
      if (starts > MAX_RELOADS + 1) return onPhase("circle");
      port?.close();
      const channel = new MessageChannel();
      port = channel.port1;
      port.onmessage = onPort;
      // "*" because a frame without an origin can't be named. It can only hold the preview address (frame-src).
      frame.contentWindow.postMessage({ type: "run", html }, "*", [channel.port2]);
      onPhase("running");
    }

    window.addEventListener("message", onReady);
    frame.src = PREVIEW_URL; // set here, so "ready" can't come before we listen
    return () => {
      window.removeEventListener("message", onReady);
      clearTimeout(wait);
      port?.close();
    };
  }, [html, onLines, onClear, onPhase]);

  return (
    <iframe
      ref={ref}
      className={`cv-frame ${narrow ? "narrow" : ""}`}
      title="Preview of the canvas"
      sandbox="allow-scripts allow-forms"
      allow=""
      referrerPolicy="no-referrer"
    />
  );
}

const WHY = {
  stopped: "Stopped.",
  silent: "The preview address did not answer. Check your connection. A blocker in your browser can also stop it.",
  flood: "Stopped, because the page sent too many messages.",
  circle: "Stopped, because the page kept reloading itself.",
  unsaved: "Your newest text isn't saved yet. If this page hangs the browser, that text would be lost.",
};

// `onFix` (canvas C3) sends one error to the AI, only when the person presses its button. Not there = not possible now.
// `prepare` saves first and answers true when everything is stored; `getText` gives the text to run.
export default function CanvasPreview({ prepare, getText, full, onGoToLine, onFix }) {
  const [run, setRun] = useState(null); // { id, html }
  const [phase, setPhase] = useState("starting"); // starting | running | one of WHY
  const [lines, setLines] = useState([]);
  const [open, setOpen] = useState(!full);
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
    setRun({ id: seq, html: callsRef.current.getText() });
  }, []);

  useEffect(() => {
    const first = setTimeout(() => begin(false), 0);
    return () => {
      clearTimeout(first);
      seqRef.current += 1;
    };
  }, [begin]);

  const onLines = useCallback((more) => setLines((have) => [...have, ...more].slice(-MAX_LINES)), []);
  const onClear = useCallback(() => setLines([]), []);
  const onPhase = useCallback((next) => {
    setPhase(next);
    if (next !== "running") setRun(null);
  }, []);

  function stop() {
    seqRef.current += 1;
    onPhase("stopped");
  }

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [lines, open]);

  const errors = lines.filter((l) => l.level === "error").length;
  const count = lines.length === 1 ? "1 message" : `${lines.length} messages`;
  return (
    <div className="cv-preview">
      <div className="cv-run">
        {!full && (
          <div className="cv-tabs" role="group" aria-label="Width of the preview">
            <button type="button" className={`cv-btn ${narrow ? "" : "on"}`} aria-pressed={!narrow} onClick={() => setNarrow(false)}>Full</button>
            <button type="button" className={`cv-btn ${narrow ? "on" : ""}`} aria-pressed={narrow} onClick={() => setNarrow(true)}>Phone</button>
          </div>
        )}
        <span className="cv-space" />
        <button type="button" className="cv-btn" onClick={() => begin(false)}><Icon icon={RotateCw} size={13} /> {run ? "Reload" : "Run"}</button>
        <button type="button" className="cv-btn" disabled={!run} onClick={stop}><Icon icon={Square} size={12} /> Stop</button>
      </div>

      <div className="cv-stage">
        {run ? (
          <Frame key={run.id} html={run.html} narrow={narrow && !full} onLines={onLines} onClear={onClear} onPhase={onPhase} />
        ) : (
          <div className="cv-empty">
            <p role="status">{WHY[phase] || "Starting the preview…"}</p>
            {phase === "unsaved" && <button type="button" className="cv-btn" onClick={() => begin(true)}>Run it anyway</button>}
          </div>
        )}
      </div>

      <div className="cv-console">
        <button type="button" className="cv-console-head" aria-expanded={open} onClick={() => setOpen(!open)}>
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
