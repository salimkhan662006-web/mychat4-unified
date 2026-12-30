// What the model wrote before its answer: one closed line that opens to the text. Plain text on purpose, so a link or a
// picture inside it stays dead. `thoughts` comes from the server: { text, cut } or { why: "maker" }.
import { useId, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import Icon from "./Icon";

export default function Thinking({ thoughts, provider, models, tile = false }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!thoughts) return null;
  const key = (provider || "").split(" · ")[0];
  const name = (models || []).find((m) => m.id === key)?.label || key || "The AI";
  if (!thoughts.text) {
    if (thoughts.why !== "maker") return null;
    const why = `${name} doesn't show its thinking, because its maker advises against it.`;
    return tile
      ? <section className="ax-tile g th-tile"><div className="ax-head"><h3>How it thought</h3></div><p>{why}</p></section>
      : <p className="th-none">{why}</p>;
  }
  const body = open && (
    <div className="th-body" id={id}>
      <div className="th-text" tabIndex={0} role="group" aria-label="What the AI wrote before its answer">{thoughts.text}{thoughts.cut && "\n\n(It went on. Only the first part is shown.)"}</div>
      <p className="th-foot">{name}&rsquo;s own words, not checked. They don&rsquo;t prove the answer. Not saved with the chat.</p>
    </div>
  );
  if (tile) {
    return (
      <section className="ax-tile g th-tile">
        <div className="ax-head">
          <h3>How it thought</h3>
          <button type="button" className="btn-bare ax-act" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={open ? "Hide how it thought" : "Show how it thought"} onClick={() => setOpen(!open)}>{open ? "Hide" : "Show"}</button>
        </div>
        {body}
      </section>
    );
  }
  return (
    <div className="th">
      <button type="button" className="btn-bare th-head" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <Icon icon={open ? ChevronDown : ChevronRight} size={15} />How it thought
      </button>
      {body}
    </div>
  );
}
