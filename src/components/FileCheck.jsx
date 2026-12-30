// The result of "Check this answer" for a workforce answer: every sentence with its mark. Tapping a mark shows the
// lines of the file. The button itself is in the row of AnswerTrace.jsx, and this takes its place.
import { useId, useState } from "react";
import { CircleCheck, CircleDashed, CircleHelp, CircleX } from "lucide-react";
import Icon from "./Icon";
import CheckLeft from "./CheckLeft";
import { partsOf, showsParts } from "../answerCheck";
import { aboutProof, fileCheckLeftOut, fileCheckLine, fileCheckNote, fileMark, placeOf, quoteLines } from "../fileCheck";

const ICONS = { backed: CircleCheck, partly: CircleDashed, contradicted: CircleX };

function Proof({ item, showSays }) {
  return (
    <div className="check-proof">
      {showSays && <div className="check-part-text">{item.says === "contradicts" ? "Says something else" : "Agrees"}: {placeOf(item)}</div>}
      <div className="check-code" tabIndex={0} role="region" aria-label={`Quoted from ${placeOf(item)}`}>
        <div>
          {quoteLines(item).map(([n, text], i) => (
            <div key={i} className="check-code-line">{n !== null && <span className="check-code-no">{n}</span>}<span>{text}</span></div>
          ))}
        </div>
      </div>
      <div className="check-hint">{aboutProof(item)}</div>
    </div>
  );
}

function Claim({ claim }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const mark = fileMark(claim);
  const named = showsParts(claim);
  const parts = partsOf(claim).filter((p) => named || p.proof.length > 0);
  const several = parts.reduce((n, p) => n + p.proof.length, 0) > 1 || claim.mark === "partly";
  return (
    <li className="check-claim">
      <div className="check-claim-text" dir="auto">{claim.text}</div>
      <button type="button" className={`check-mark ${mark.tone}`} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        <Icon icon={ICONS[claim.mark] || CircleHelp} size={13} /><span>{mark.label}</span>
      </button>
      <div id={panelId} className="check-panel" hidden={!open}>
        {parts.map((part, i) => (
          <div key={i} className="check-part">
            {named && <div className="check-part-text" dir="auto">{part.text}</div>}
            {part.proof.map((p, j) => <Proof key={j} item={p} showSays={several} />)}
            {named && part.proof.length === 0 && <div className="check-hint">No line we compared shows this part.</div>}
          </div>
        ))}
        {mark.text && <div className="check-hint">{mark.text}</div>}
      </div>
    </li>
  );
}

export default function FileCheck({ check, fresh }) {
  const more = fileCheckLeftOut(check);
  return (
    <section className="answer-check file-check" aria-label="Check of this answer">
      <div className="check-head" role="status">{fileCheckLine(check)}</div>
      <ul className="check-claims">
        {check.claims.map((c, i) => <Claim key={i} claim={c} />)}
      </ul>
      {more && <div className="check-hint">{more}</div>}
      <div className="check-hint">{fileCheckNote(check)}</div>
      <CheckLeft fresh={fresh} />
    </section>
  );
}
