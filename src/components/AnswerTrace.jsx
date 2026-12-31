// IM-5a: "Used 5 parts from 3 files · 3 cited" under a workforce answer.
// Tap it for the list: which part of which file the AI was given, how it got in (matched your words,
// you named the file, followed your line, ...) and whether the answer cited it. Tap a part to read it.
// The list holds no file text; a part's text is loaded from the server only when you open it.
// Exodus step 5: an answer with a receipt has "Shared 2 files with 2 AIs" in its place (Receipt.jsx). This list stays for
// answers from before.
// Exodus step 4: "Check this answer" is in the same row. It compares every sentence with the approved files.
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileText, Network, ShieldCheck } from "lucide-react";
import { howItGotIn, traceSummary } from "../answerTrace";
import { usesFiles } from "../fileCheck";
import { useAnswerCheck } from "../useAnswerCheck";
import { useIsMobile } from "../useIsMobile";
import { useReceipt } from "../useReceipt";
import FileCheck from "./FileCheck";
import Icon from "./Icon";
import PartText from "./PartText";
import { ReceiptPanel, ReceiptPill, ReceiptRow } from "./Receipt";

function PartRow({ boxId, p }) {
  const [open, setOpen] = useState(false);
  const part = useMemo(() => ({ n: p.part, chars: p.chars }), [p.part, p.chars]);

  return (
    <li className={`trace-part ${p.cited ? "cited" : ""}`}>
      <button type="button" className="trace-part-head" onClick={() => setOpen(!open)} disabled={!p.file_id}
        title={p.file_id ? "Show what the AI was given" : "This part can't be opened"}>
        <span className="trace-num">{p.n}</span>
        <span className="trace-file">
          <Icon icon={FileText} size={12} className="ico-inline" />
          {p.file} · part {p.part}
        </span>
        <span className="trace-how">{howItGotIn(p)}</span>
        {p.cited && <span className="trace-cited">cited</span>}
      </button>
      {open && <PartText boxId={boxId} fileId={p.file_id} part={part} />}
    </li>
  );
}

// savedIdOf: gives the answer's id in the database. Missing in an incognito chat, whose answers can't be checked.
export default function AnswerTrace({ message, onShowInGraph, savedIdOf }) {
  const trace = message.trace;
  const { check, fresh, busy, error, run, receipt: checkReceipt } = useAnswerCheck(message.check, () => savedIdOf(message));
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const receipt = useReceipt(message.receipt);
  const parts = trace?.parts || [];
  if (!parts.length && !trace?.map) return null;
  return (
    <div className="answer-trace">
      <div className="trace-row">
        {receipt ? <ReceiptPill r={receipt} /> : (
          <button type="button" className="trace-summary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            <Icon icon={open ? ChevronDown : ChevronRight} size={13} />
            <span>{traceSummary(trace)}</span>
          </button>
        )}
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
      {receipt && <ReceiptPanel r={receipt} trace={trace} check={checkReceipt} />}
      {!receipt && open && (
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
      {!receipt && <ReceiptRow receipt={checkReceipt} />}
    </div>
  );
}
