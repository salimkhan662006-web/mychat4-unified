// Exodus step 5: "Everything shared in this chat", all its receipts added up by our server. Opened from any receipt.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { sharedInChat } from "../api";
import { aiName } from "../aiNames";
import { count, placeInTotal } from "../receipts";
import Icon from "./Icon";

const KINDS = {
  chat: "Chat answers",
  document: "Questions about a document",
  search: "Web searches",
  file: "Presentations and spreadsheets",
  canvas: "Canvas requests",
  verify: "Checked answers",
  change: "Changes to a repository",
  picture: "Pictures",
  suggest: "Suggestions",
};
const day = (at) => new Date(at).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });

export default function SharedInChat({ chatId, onClose }) {
  const [state, setState] = useState({});
  const [again, setAgain] = useState(0);
  const boxRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    let left = false;
    sharedInChat(chatId).then((total) => !left && setState({ total }), (err) => !left && setState({ problem: err.message }));
    return () => { left = true; };
  }, [chatId, again]);

  // Esc closes, Tab stays inside, and the focus goes back to the link that opened it.
  useEffect(() => {
    const before = document.activeElement;
    boxRef.current?.focus();
    function onKey(e) {
      if (e.key === "Escape") return closeRef.current();
      if (e.key !== "Tab") return;
      const all = [...boxRef.current.querySelectorAll("button")];
      const edge = e.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement !== edge && document.activeElement !== boxRef.current) return;
      e.preventDefault();
      (e.shiftKey ? all.at(-1) : all[0]).focus();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, []);

  const { total, problem } = state;
  return (
    <div className="cf-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cf-dialog shared-dialog" role="dialog" aria-modal="true" aria-labelledby="shared-title" ref={boxRef} tabIndex={-1}>
        <div className="shared-head">
          <h2 className="cf-title" id="shared-title">Everything shared in this chat</h2>
          <button type="button" className="btn-bare shared-close" aria-label="Close" onClick={onClose}><Icon icon={X} size={16} /></button>
        </div>
        <div className="rcp shared-body">
          {!total && !problem && <p role="status">Adding it up…</p>}
          {problem && <p role="alert">{problem} <button type="button" className="btn-bare rcp-again" onClick={() => { setState({}); setAgain((n) => n + 1); }}>Try again</button></p>}
          {total && <Total total={total} />}
        </div>
      </div>
    </div>
  );
}

function Total({ total }) {
  if (!total.receipts) return <p>There is no receipt in this chat yet.</p>;
  return (
    <>
      <p className="rcp-foot">{total.more ? "The newest " : ""}{count(total.receipts, "receipt")}, since {day(total.since)}.</p>
      <h4>Who got something</h4>
      {total.who.length === 0 && <p>Nobody. No request reached an AI.</p>}
      <ul className="rcp-who">
        {total.who.map((w) => (
          <li key={w.ai || w.service}>
            <b>{aiName(w.ai || w.service)}</b>
            <span className="rcp-value">{count(w.times, "time")}{w.files > 0 && `, ${count(w.files, "file")}`}</span>
            <span className={w.service ? "rcp-soft warn" : "rcp-soft"}>{placeInTotal(w)}</span>
          </li>
        ))}
      </ul>
      <h4>Files whose text went out</h4>
      {total.files.length === 0 && <p>None.</p>}
      <ul className="rcp-list">
        {total.files.map((f) => (
          <li key={f.id} className="rcp-fact">
            <span className="rcp-name">{f.name}</span>
            <span className="rcp-value">{count(f.times, "time")}{f.parts > 0 && `, ${count(f.parts, "part")}`}</span>
          </li>
        ))}
      </ul>
      <h4>What for</h4>
      <ul className="rcp-list">
        {Object.entries(total.kinds).map(([kind, n]) => <li key={kind} className="rcp-fact"><span>{KINDS[kind] || kind}</span><span className="rcp-value">{n}</span></li>)}
        {total.left_out > 0 && <li className="rcp-fact"><span>Most files left out at once</span><span className="rcp-value">{total.left_out}</span></li>}
      </ul>
      {total.open > 0 && <p>For {count(total.open, "receipt")} our server never heard how it ended, so what is listed there may have been sent too.</p>}
      <p className="rcp-foot">
        Added up by our server from the receipts of this chat. Answers from before receipts existed, suggested notes and groups, and pictures
        made before this chat had a message are not in it.
      </p>
    </>
  );
}
