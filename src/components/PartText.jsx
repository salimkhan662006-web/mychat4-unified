// The text of one part of a workforce file, loaded from the server when it is opened. `part` = { n, chars, sha }.
// With a fingerprint from the receipt it also says when the file has changed since it was sent.
import { useEffect, useState } from "react";
import { readBoxPart } from "../api";
import { sameText } from "../receipts";

export default function PartText({ boxId, fileId, part }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let left = false;
    readBoxPart(boxId, fileId, part.n)
      .then(async (r) => ({ text: r.content, note: r.hidden || "", same: r.content === null ? null : await sameText(r.content, part) }))
      .catch((e) => ({ text: null, note: String(e.message || e).replace(/^Could not load this part: /, "") }))
      .then((s) => !left && setState(s));
    return () => { left = true; };
  }, [boxId, fileId, part]);

  if (state.loading) return <div className="trace-part-body"><div className="trace-muted">Loading…</div></div>;
  const changed = state.same === false;
  return (
    <div className="trace-part-body">
      {changed && <div className="rcp-changed">This is no longer the text that was sent. The file has changed since then.</div>}
      {state.text !== null && <pre className="trace-pre">{state.text}</pre>}
      {state.text !== null && !changed && part.chars > 0 && part.chars < state.text.length && (
        <div className="trace-muted">
          The AI was given the first {part.chars.toLocaleString()} characters of this part, because your question named many files.
        </div>
      )}
      {state.note && <div className="trace-muted">{state.note}</div>}
    </div>
  );
}
