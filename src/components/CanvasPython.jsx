// Canvas C5: runs the canvas as a Python script and shows its output like a terminal.
// Python runs in CanvasFrame.jsx on the preview address, in a thread of its own, so an endless loop can't freeze the
// app. This site only passes Python's own files on (pythonFiles.js). What comes back is untrusted: plain text, cut to
// size. Every run starts fresh, and nothing of it is stored.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Play, Square } from "lucide-react";
import Icon from "./Icon";
import CanvasFrame from "./CanvasFrame";
import { CopyButton } from "./Markdown";
import { pythonFiles } from "../pythonFiles";
import { addOutput } from "../pythonOutput";

const WHY = {
  loading: "Loading Python… The first time this can take a while (about 7 MB).",
  starting: "Starting Python…",
  asking: "The script waits for your answer.",
  stopped: "Stopped.",
  gone: "Python couldn't be loaded. Check your connection. If the site was just updated, reload it.",
  silent: "The preview address did not answer. Check your connection. A blocker in your browser can also stop it.",
  flood: "Stopped, because the script sent too many messages.",
  circle: "Stopped, because the preview kept restarting.",
  toomuch: "Stopped, because the script printed more than 200,000 characters.",
};
const BUSY = ["loading", "starting", "running", "asking"];

function Seconds({ since }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const tick = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  return <>{Math.max(0, Math.round((now - since) / 1000))} s</>;
}

// `visible` = the Output tab is open. The output stays while the code is looked at. Coming back runs the script again
// only when its text is another one than before. `bar` is the place in the row of Output and Code where the buttons go;
// without it they get a row of their own. `onFix` sends one error to the AI, only when its button is pressed.
export default function CanvasPython({ visible, bar, prepare, getText, onGoToLine, onFix }) {
  const [run, setRun] = useState(null); // { id, first }
  const [phase, setPhase] = useState("starting"); // running | done | broken | one of WHY
  const [parts, setParts] = useState([]); // [{ kind: out | err | typed, text }]
  const [failed, setFailed] = useState(null); // { text, line, last }
  const [time, setTime] = useState(0); // when it started; the seconds it took once it is done
  const [typed, setTyped] = useState("");
  const seqRef = useRef(0);
  const ranRef = useRef(null);
  const startedRef = useRef(0);
  const sendRef = useRef(null);
  const boxRef = useRef(null);
  const askRef = useRef(null);
  const callsRef = useRef({ prepare, getText });
  useEffect(() => {
    callsRef.current = { prepare, getText };
  });

  const end = useCallback((next) => {
    setRun(null);
    setPhase(next);
  }, []);

  const begin = useCallback(async () => {
    const seq = ++seqRef.current;
    callsRef.current.prepare(); // saves what was typed; the run doesn't wait for it
    const code = callsRef.current.getText();
    ranRef.current = code;
    setRun(null);
    setParts([]);
    setFailed(null);
    setTyped("");
    setPhase("loading");
    try {
      const files = await pythonFiles();
      if (seq !== seqRef.current) return;
      setPhase("starting");
      setRun({ id: seq, first: { type: "python", code, ...files } });
    } catch {
      if (seq === seqRef.current) setPhase("gone");
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    const start = setTimeout(() => ranRef.current !== callsRef.current.getText() && begin(), 0);
    return () => clearTimeout(start);
  }, [visible, begin]);
  useEffect(() => () => void (seqRef.current += 1), []);

  const onMessage = useCallback((data) => {
    if (data.type === "running") {
      startedRef.current = performance.now();
      setTime(startedRef.current);
      setPhase("running");
    } else if (data.type === "out" && Array.isArray(data.parts)) {
      setParts((have) => data.parts.slice(0, 1000).reduce((all, p) => addOutput(all, p?.kind === "err" ? "err" : "out", p?.text), have));
    } else if (data.type === "ask") {
      setPhase("asking");
    } else if (data.type === "done") {
      const f = data.failed;
      setTime((performance.now() - startedRef.current) / 1000);
      if (f && typeof f === "object") {
        const text = String(f.text || "").slice(0, 10000);
        setFailed({ text, line: Number.isInteger(f.line) && f.line > 0 ? f.line : 0, last: String(f.last || "").slice(0, 400) });
      }
      end("done");
    } else if (data.type === "toomuch") {
      end("toomuch");
    } else if (data.type === "broken") {
      setFailed({ text: String(data.text || "").slice(0, 500), line: 0, last: "" });
      end("broken");
    }
  }, [end]);

  const onPhase = useCallback((next) => next !== "running" && end(next), [end]); // "running" here: the frame is there

  function stop() {
    seqRef.current += 1;
    end("stopped");
  }

  function answer(e) {
    e.preventDefault();
    setParts((have) => addOutput(have, "typed", `${typed}\n`));
    sendRef.current?.({ type: "answer", text: typed });
    setTyped("");
    setPhase("running");
  }

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [parts, failed, phase]);
  useEffect(() => {
    if (phase === "asking" && visible) askRef.current?.focus();
  }, [phase, visible]);

  const busy = BUSY.includes(phase);
  const words =
    phase === "running" ? <>Running… <Seconds since={time} /></>
    : phase === "done" ? `${failed ? "Ended with an error" : "Finished"} after ${time < 10 ? time.toFixed(1) : Math.round(time)} s.`
    : phase === "broken" ? "Python could not be started in this browser."
    : WHY[phase];
  const output = parts.map((p) => p.text).join("") + (failed?.text || "");
  const buttons = (
    <>
      <span className="cv-py-state" role="status">{words}</span>
      {output && <CopyButton text={output} label="Copy output" className="cv-btn" />}
      {busy ? (
        <button type="button" className="cv-btn" onClick={stop}><Icon icon={Square} size={12} /> Stop</button>
      ) : (
        <button type="button" className="cv-btn" onClick={begin}><Icon icon={Play} size={13} /> Run again</button>
      )}
    </>
  );
  return (
    <div className="cv-preview" hidden={!visible}>
      {bar ? visible && createPortal(buttons, bar) : <div className="cv-run">{buttons}</div>}
      <div className="cv-term" ref={boxRef}>
        {parts.map((p, i) => <span key={i} className={p.kind}>{p.text}</span>)}
        {phase === "asking" && (
          <form className="cv-term-ask" onSubmit={answer}>
            <input ref={askRef} value={typed} maxLength={10000} aria-label="Your answer to the script" autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} />
            <button type="submit" className="cv-btn strong">Enter</button>
          </form>
        )}
        {failed && <span className="err">{failed.text}</span>}
        {failed?.last && (
          <div className="cv-term-help">
            {failed.line > 0 && <button type="button" className="cv-btn" onClick={() => onGoToLine(failed.line)}>Go to line {failed.line}</button>}
            {onFix && <button type="button" className="cv-btn" title="Sends this error message and the canvas to the AI" onClick={() => onFix(failed)}>Ask the AI to fix it</button>}
          </div>
        )}
        {phase === "done" && !output && <span className="quiet">The script ended without printing anything.</span>}
      </div>
      {run && <CanvasFrame key={run.id} page="python" first={run.first} className="cv-frame-hidden" tabIndex={-1} aria-hidden="true" onMessage={onMessage} onPhase={onPhase} sendRef={sendRef} />}
    </div>
  );
}
