// IM-5a: "Used 5 parts from 3 files · 3 cited" under a workforce answer.
// Tap it for the list: which part of which file the AI was given, how it got in (matched your words,
// you named the file, followed your line, ...) and whether the answer cited it. Tap a part to read it.
// The list holds no file text; a part's text is loaded from the server only when you open it.
// Exodus step 4: "Check this answer" is in the same row. It compares every sentence with the approved files.
import { useState } from "react";
import { ChevronDown, ChevronRight, FileText, Network, ShieldCheck } from "lucide-react";
import { readBoxPart } from "../api";
import { howItGotIn, traceSummary } from "../answerTrace";
import { usesFiles } from "../fileCheck";
import { useAnswerCheck } from "../useAnswerCheck";
import { useIsMobile } from "../useIsMobile";
import FileCheck from "./FileCheck";
import Icon from "./Icon";

function PartRow({ boxId, p }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ loading: false, text: null, note: "" });

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || state.text !== null || state.loading || !p.file_id) return;
    setState({ loading: true, text: null, note: "" });
    try {
      const r = await readBoxPart(boxId, p.file_id, p.part);
      setState({ loading: false, text: r.content, note: r.hidden || "" });
    } catch (e) {
      setState({ loading: false, text: null, note: String(e.message || e).replace(/^Could not load this part: /, "") });
    }
  }

  return (
    <li className={`trace-part ${p.cited ? "cited" : ""}`}>
      <button type="button" className="trace-part-head" onClick={toggle} disabled={!p.file_id}
        title={p.file_id ? "Show what the AI was given" : "This part can't be opened"}>
        <span className="trace-num">{p.n}</span>
        <span className="trace-file">
          <Icon icon={FileText} size={12} className="ico-inline" />
          {p.file} · part {p.part}
        </span>
        <span className="trace-how">{howItGotIn(p)}</span>
        {p.cited && <span className="trace-cited">cited</span>}
      </button>
      {open && (
        <div className="trace-part-body">
          {state.loading && <div className="trace-muted">Loading…</div>}
          {!state.loading && state.text !== null && <pre className="trace-pre">{state.text}</pre>}
          {!state.loading && state.text !== null && p.chars > 0 && p.chars < state.text.length && (
            <div className="trace-muted">
              The AI was given the first {p.chars.toLocaleString()} characters of this part, because your question named many files.
            </div>
          )}
          {!state.loading && state.note && <div className="trace-muted">{state.note}</div>}
        </div>
      )}
    </li>
  );
}

// savedIdOf: gives the answer's id in the database. Missing in an incognito chat, whose answers can't be checked.
export default function AnswerTrace({ message, onShowInGraph, savedIdOf }) {
  const trace = message.trace;
  const { check, fresh, busy, error, run } = useAnswerCheck(message.check, () => savedIdOf(message));
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const parts = trace?.parts || [];
  if (!parts.length && !trace?.map) return null;
  return (
    <div className="answer-trace">
      <div className="trace-row">
        <button type="button" className="trace-summary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <Icon icon={open ? ChevronDown : ChevronRight} size={13} />
          <span>{traceSummary(trace)}</span>
        </button>
        {onShowInGraph && trace.box_id && parts.some((p) => p.file_id) && (
          <button type="button" className="trace-summary trace-graph-btn" onClick={() => onShowInGraph(trace)}
            title="Open the workforce graph with the files and lines this answer used lit up">
            <Icon icon={Network} size={13} />
            <span>{isMobile ? "Show in map" : "Show in graph"}</span>
          </button>
        )}
        {!check && savedIdOf && usesFiles(message) && (
          <button type="button" className="trace-summary trace-check" onClick={run} disabled={busy}
            title="Compares each sentence with the approved files of this workforce">
            <Icon icon={ShieldCheck} size={13} />
            <span>{busy ? "Checking…" : "Check this answer"}</span>
          </button>
        )}
      </div>
      {busy && <div className="check-hint" role="status">Comparing each sentence with your approved files.</div>}
      {error && <div className="check-error" role="alert">{error}</div>}
      {open && (
        <div className="trace-panel">
          {parts.length > 0 && (
            <ul className="trace-list">
              {parts.map((p) => (
                <PartRow key={p.n} boxId={trace.box_id} p={p} />
              ))}
            </ul>
          )}
          {trace.map && (
            <div className="trace-map">
              Also given: the workforce map (file names, how they are connected with the line labels, the
              groups and the pinned routes). It is sent only with questions about the map.
            </div>
          )}
          <div className="trace-foot">
            {trace.budget && parts.length ? `${Number(trace.chars || 0).toLocaleString()} of ${Number(trace.budget).toLocaleString()} characters of file text used. ` : ""}
            {parts.length > 0 && "A citation is checked to exist and to have been given to the AI, not checked to be true."}
            {trace.dropped > 0 && ` ${trace.dropped} made-up ${trace.dropped === 1 ? "citation was" : "citations were"} removed.`}
          </div>
        </div>
      )}
      {check && <FileCheck check={check} fresh={fresh} />}
    </div>
  );
}
