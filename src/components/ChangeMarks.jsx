// Exodus step 4: what the AI says about its change, sentence by sentence, compared with the lines that really changed.
// For your information only: a mark never locks "Approve and send".
import { describedChange, missedText } from "../fileCheck";

/** Rows of a <dl className="rc-facts">. */
export default function ChangeMarks({ item }) {
  const said = describedChange(item);
  if (!said) return item.note ? <div><dt>What the AI says it does</dt><dd>{item.note}</dd></div> : null;
  return (
    <>
      {said.rows.map((row, i) => (
        <div key={i} className="rc-said">
          <dt dir="auto">&ldquo;{row.text}&rdquo;</dt>
          <dd><span className={`check-mark ${row.mark.tone}`}>{row.mark.label}</span></dd>
          {said.hint && <dd className="rc-hint">{said.hint}</dd>}
        </div>
      ))}
      {said.missed && (
        <div>
          <dt>Changes the AI didn&apos;t mention</dt>
          {said.missed.length ? <dd><span className="check-mark care">{missedText(said.missed)}</span></dd> : <dd className="good">none found</dd>}
        </div>
      )}
    </>
  );
}
