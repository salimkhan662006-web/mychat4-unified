// The data receipt under an answer: which AI got what, and what stayed here (Exodus step 5).
// The button and the panel are apart, so that every aesthetic can put them where they belong: in the row of a workforce
// answer, at the end of the "answered" line, in NeoXA's Answer record, or as a tile in AcentXE.
import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { howItGotIn } from "../answerTrace";
import { count, whatWasSent, whoGotIt } from "../receipts";
import Icon from "./Icon";
import PartText from "./PartText";

function FilePart({ boxId, fileId, part, used }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button type="button" className="btn-bare rcp-part" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon icon={open ? ChevronDown : ChevronRight} size={12} />
        <span>Part {part.n}</span>
        <span className="rcp-soft">{[used && howItGotIn(used), used?.cited && `cited as ${used.n}`].filter(Boolean).join(", ")}</span>
      </button>
      {open && <PartText boxId={boxId} fileId={fileId} part={part} />}
    </li>
  );
}

function FileRow({ boxId, file, trace }) {
  const [open, setOpen] = useState(false);
  const used = new Map((trace?.parts || []).filter((p) => p.file_id === file.id).map((p) => [p.part, p]));
  const cited = [...used.values()].filter((p) => p.cited).map((p) => p.n);
  return (
    <li>
      <button type="button" className="btn-bare rcp-file" aria-expanded={open} onClick={() => setOpen(!open)} title="Show the parts that were sent">
        <Icon icon={open ? ChevronDown : ChevronRight} size={13} />
        <span className="rcp-name">{file.name}</span>
        <span className="rcp-value">{count(file.chars, "character")}</span>
        <span className="rcp-soft">
          {[count(file.parts.length, "part"), file.hidden ? count(file.hidden, "hidden line") : "", cited.length ? `cited as ${cited.join(", ")}` : ""].filter(Boolean).join(", ")}
        </span>
      </button>
      {open && (
        <ul className="rcp-parts">
          {file.parts.map((p) => <FilePart key={p.n} boxId={boxId} fileId={file.id} part={p} used={used.get(p.n)} />)}
        </ul>
      )}
    </li>
  );
}

function Fact({ name, value, children }) {
  return (
    <li className="rcp-fact">
      <span>{name}{children && <span className="rcp-soft">{children}</span>}</span>
      <span className="rcp-value">{value}</span>
    </li>
  );
}

// `r` comes from useReceipt.
export function ReceiptPanel({ r, trace }) {
  const { id, receipt, still, problem, loading, onAgain } = r;
  if (!r.open) return null;
  if (loading) return <div className="trace-panel rcp" id={id} role="status">Loading…</div>;
  if (problem) {
    return (
      <div className="trace-panel rcp" id={id}>
        <p role="status">{problem}</p>
        <button type="button" className="btn-bare rcp-again" onClick={onAgain}>Look again</button>
      </div>
    );
  }
  const who = whoGotIt(receipt.rounds);
  const sent = whatWasSent(receipt.rounds);
  const when = new Date(receipt.created_at);
  const open = receipt.state === "open";
  const nothing = !open && !receipt.ais;
  return (
    <div className="trace-panel rcp" id={id}>
      <h4>Who got it</h4>
      {who.length > 0 && (
        <ul className="rcp-who">
          {who.map((w) => (
            <li key={w.ai}>
              <b>{w.name}</b>
              <span className={`rcp-mark ${w.tone}`}>{w.mark}</span>
              <span className="rcp-soft">{w.place} {w.note}</span>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <p>
          {still ? "The AI may still be working on it. " : "Our server never heard how this ended, so what is listed below may have been sent. "}
          {still && <button type="button" className="btn-bare rcp-again" onClick={onAgain}>Look again</button>}
        </p>
      )}
      {nothing && <p>{who.length ? "No AI could be reached, so nothing was sent." : "No AI was available, so nothing was sent."}</p>}
      {!nothing && (
        <>
          <h4>{open ? "What was ready to be sent" : who.length > 1 ? "What each of them got" : "What it got"}</h4>
          <ul className="rcp-list">
            <Fact name="Your message" value={count(sent.message, "character")} />
            {sent.earlier > 0 && <Fact name="Earlier messages of this chat" value={sent.earlier}>They can repeat text from files shared before.</Fact>}
            {sent.pictures > 0 && <Fact name="Pictures" value={sent.pictures} />}
            {sent.stills > 0 && <Fact name="Stills of your video" value={sent.stills} />}
            {sent.files.map((f) => <FileRow key={f.id} boxId={sent.box} file={f} trace={trace} />)}
            {(sent.instructions || sent.notes > 0) && (
              <Fact name="From the workforce" value={[sent.instructions ? "instructions" : "", sent.notes ? count(sent.notes, "note") : ""].filter(Boolean).join(", ")} />
            )}
            {sent.map && <Fact name="The workforce map" value="yes">File names and how the files are connected.</Fact>}
            {sent.names + sent.waiting > 0 && (
              <Fact name="File names only" value={[sent.names ? count(sent.names, "file") : "", sent.waiting ? `${sent.waiting} waiting` : ""].filter(Boolean).join(", ")} />
            )}
          </ul>
          {(sent.leftOut > 0 || sent.waiting > 0 || sent.hidden > 0 || sent.older || sent.notCounted) && (
            <>
              <h4>What stayed here</h4>
              <ul className="rcp-list">
                {sent.leftOut > 0 && <Fact name="Files left out" value={sent.leftOut}>By you, by your rules, or because the name says it holds keys.</Fact>}
                {sent.notCounted && <Fact name="Files your rules leave out on GitHub" value="not counted this time" />}
                {sent.waiting > 0 && <Fact name="Files waiting for your approval" value={sent.waiting}>Only their names went.</Fact>}
                {sent.hidden > 0 && <Fact name="Hidden lines in the parts that were sent" value={sent.hidden} />}
                {sent.older && <Fact name="Older messages of this chat" value="not sent" />}
              </ul>
            </>
          )}
        </>
      )}
      {trace?.parts?.length > 0 && (
        <p className="rcp-foot">
          {trace.budget ? `${Number(trace.chars || 0).toLocaleString()} of ${Number(trace.budget).toLocaleString()} characters of file text used. ` : ""}
          A citation is checked to exist and to have been given to the AI, not checked to be true.
          {trace.dropped > 0 && ` ${trace.dropped} made-up ${trace.dropped === 1 ? "citation was" : "citations were"} removed.`}
        </p>
      )}
      <p className="rcp-foot">
        {when.toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}. Written by our server.
        What a company does with the text afterwards is its promise, and we can&apos;t see it.
        {receipt.saved === false && " This receipt couldn't be saved. It is gone when you close this chat."}
        {receipt.saved === null && " Incognito: it is only in this tab and is not saved."}
      </p>
    </div>
  );
}

// The button on its own: under a note ("Stopped. ...") and in NeoXA's Answer record.
export function ReceiptPill({ r }) {
  return (
    <button type="button" className="trace-summary" title="Which AI got what" {...r.press}>
      <Icon icon={r.open ? ChevronDown : ChevronRight} size={13} />
      <span>{r.summary}</span>
    </button>
  );
}
