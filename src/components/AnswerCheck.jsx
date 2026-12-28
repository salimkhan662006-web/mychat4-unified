// "Check this answer" under a web-search answer: the server opens the cited pages and marks every sentence that names
// a source. Tapping a mark shows what the page says. The result is saved with the answer, so it is there when the chat
// is opened again. It is kept here and not in the chat's messages, because a change there scrolls the chat to its end.
import { useId, useState } from "react";
import { CircleCheck, CircleDashed, CircleDot, CircleHelp, CircleX, ExternalLink, FileX, ShieldCheck } from "lucide-react";
import Icon from "./Icon";
import { checkAnswer } from "../api";
import { checkedLine, checkFrom, comparedBy, markOf, namesASource, notCovered, partsOf, showsParts } from "../answerCheck";

const ICONS = { backed: CircleCheck, one: CircleDot, partly: CircleDashed, contradicted: CircleX, unopened: FileX };

function Proof({ item, source, showSays }) {
  const url = /^https?:\/\//i.test(source?.url || "") ? source.url : null;
  return (
    <div className="check-proof">
      <div className="check-quote" dir="auto">
        <span className="search-source-num">{item.page}</span>
        <span className="check-quote-text">
          {showSays && <b>{item.says === "contradicts" ? "Says something else: " : "Agrees: "}</b>}
          &ldquo;{item.quote}&rdquo;
        </span>
      </div>
      {item.date_missing && <div className="check-hint">The date in the sentence isn&apos;t near this quote. Check it on the page.</div>}
      {url && (
        <a className="check-link" href={url} target="_blank" rel="noopener noreferrer">
          <Icon icon={ExternalLink} size={12} />Open page {item.page}
        </a>
      )}
    </div>
  );
}

function Part({ part, sources, named }) {
  const mixed = new Set(part.proof.map((p) => p.says)).size > 1;
  const against = part.proof.some((p) => p.says === "contradicts");
  return (
    <div className="check-part">
      {named && <div className="check-part-text" dir="auto">{part.text}</div>}
      {part.proof.map((p, i) => <Proof key={i} item={p} source={sources[p.page - 1]} showSays={mixed || (named && against)} />)}
      {named && part.proof.length === 0 && <div className="check-hint">Not found in the cited pages.</div>}
    </div>
  );
}

function Claim({ claim, sources }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const mark = markOf(claim);
  const parts = partsOf(claim).filter((p) => showsParts(claim) || p.proof.length > 0);
  return (
    <li className="check-claim">
      <div className="check-claim-text" dir="auto">{claim.text}</div>
      <button type="button" className={`check-mark ${mark.tone}`} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        <Icon icon={ICONS[claim.mark] || CircleHelp} size={13} />{mark.label}
      </button>
      <div id={panelId} className="check-panel" hidden={!open}>
        {parts.length > 0 && <div className="check-panel-title">{showsParts(claim) ? "What the pages say, part by part" : "What the page says"}</div>}
        {parts.map((p, i) => <Part key={i} part={p} sources={sources} named={showsParts(claim)} />)}
        {mark.text && <div className="check-hint">{mark.text}</div>}
      </div>
    </li>
  );
}

export default function AnswerCheck({ message }) {
  const sources = message.sources || [];
  const [fresh, setFresh] = useState(null); // what the server answered to this press
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const check = checkFrom(fresh?.check) || message.check;

  async function run() {
    setBusy(true);
    setError("");
    try {
      // An answer that has just arrived is still being saved; message.saving gives its id, or null when that failed.
      const id = message.savedId || (await message.saving);
      if (!id) throw new Error("This answer couldn't be saved, so it can't be checked.");
      const data = await checkAnswer(id);
      if (!checkFrom(data.check)) throw new Error("The server didn't answer properly. Please try again in a moment.");
      setFresh(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (check) {
    const rest = notCovered(check);
    return (
      <section className="answer-check" aria-label="Check of this answer">
        <div className="check-head" role="status">{checkedLine(check)}</div>
        <ul className="check-claims">
          {check.claims.map((c, i) => <Claim key={i} claim={c} sources={sources} />)}
        </ul>
        {rest && <div className="check-hint">{rest}</div>}
        <div className="check-hint">&ldquo;Backed&rdquo; means the pages say this. It does not prove that it is true. An AI{comparedBy(check)} does the comparing and can make mistakes.</div>
        {fresh && !fresh.saved && <div className="check-hint">This result couldn&apos;t be saved, so it will be gone when you reopen the chat.</div>}
        {fresh && <div className="check-hint">{Math.max(0, fresh.max - fresh.used)} of {fresh.max} checks left this month.</div>}
      </section>
    );
  }

  if (!namesASource(message.content, sources)) return null;
  if (!message.savedId && !message.saving) {
    return <div className="answer-check check-hint">Incognito answers aren&apos;t saved, so they can&apos;t be checked.</div>;
  }
  return (
    <div className="answer-check">
      <button type="button" className="check-btn" onClick={run} disabled={busy}>
        <Icon icon={ShieldCheck} size={15} />{busy ? "Checking…" : "Check this answer"}
      </button>
      <div className="check-hint" role="status">
        {busy ? "Opening the cited pages and comparing them. This can take a minute or two." : "Opens the cited pages and compares each sentence with them."}
      </div>
      {error && <div className="check-error" role="alert">{error}</div>}
    </div>
  );
}
