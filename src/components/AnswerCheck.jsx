// "Check this answer" under a web-search answer: the server opens the cited pages and marks every sentence that names
// a source. Tapping a mark shows what the page says. The result is saved with the answer, so it is there when the chat
// is opened again. An answer from a workforce is compared with its files instead: FileCheck.jsx.
import { useId, useState } from "react";
import { CircleCheck, CircleDashed, CircleDot, CircleHelp, CircleX, ExternalLink, FileX, ShieldCheck } from "lucide-react";
import Icon from "./Icon";
import CheckLeft from "./CheckLeft";
import { useAnswerCheck } from "../useAnswerCheck";
import { checkedLine, comparedBy, markOf, namesASource, notCovered, partsOf, showsParts } from "../answerCheck";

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
  // message.saving gives the id of an answer that has just arrived, or null when saving failed.
  const { check, fresh, busy, error, run } = useAnswerCheck(message.check, async () => message.savedId || (await message.saving));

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
        <CheckLeft fresh={fresh} />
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
