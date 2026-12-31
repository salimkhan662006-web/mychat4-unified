// Exodus step 3: a change to the connected repository waits here for the person: Approve, Edit or Deny, file by file.
// Used in the chat (the AI suggests) and in SendToGithub.jsx (a file of the person's own). Nothing is on GitHub before
// "Approve and send", and then only as a pull request. The server checks everything again.
// ask = { boxId, full_name, title, byAi, items, failed, changed, receipt, finish }. finish gets { sent, items }, { denied, items } or { again }.
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink, GitPullRequest } from "lucide-react";
import Icon from "./Icon";
import ChangeMarks from "./ChangeMarks";
import { ReceiptRow } from "./Receipt";
import { baseName } from "../repoPick";
import { doubtful } from "../fileCheck";
import { countFiles, sizeOf } from "../repoChange";
import { checkRepo, copyRepoFiles, lookAtChange, sendChange } from "../api";

const SIGN = { "+": "+", "-": "−", " ": " " };

function Places({ item }) {
  return (
    <div className="rc-code" tabIndex={0} role="region" aria-label={`Changed lines of ${baseName(item.path)}`}>
      <div className="rc-lines">
        {item.places.map((place, n) => (
          <div key={n} className="rc-place">
            {place.map(([kind, before, after, text], i) => (
              <div key={i} className={`rc-line ${kind === "+" ? "add" : kind === "-" ? "out" : ""}`}>
                <span className="rc-no">{after ?? before}</span>
                <span className="rc-sign">{SIGN[kind]}</span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Editor({ item, busy, onDone, onCancel }) {
  const [text, setText] = useState(item.content);
  return (
    <div className="rc-edit">
      <textarea aria-label={`Text of ${item.path}`} value={text} disabled={busy} spellCheck={false} autoCapitalize="off" autoComplete="off" onChange={(e) => setText(e.target.value)} />
      <div className="ra-actions">
        <button type="button" className="bx-btn primary" disabled={busy || !text.trim()} onClick={() => onDone(text)}>Use this text</button>
        <button type="button" className="bx-btn ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

export default function RepoChange({ ask }) {
  const { boxId, byAi } = ask;
  const [items, setItems] = useState(ask.items);
  const [picked, setPicked] = useState(() => new Set(ask.items.map((i) => i.path)));
  const [open, setOpen] = useState(() => (ask.items.length === 1 ? ask.items[0].path : null)); // whose lines show
  const [editing, setEditing] = useState(null);
  const [newer, setNewer] = useState(ask.changed || []); // files with a newer version on GitHub
  const [allow, setAllow] = useState(null); // where the second permission is given at GitHub
  const [wentThere, setWentThere] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const cardRef = useRef(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);
  useEffect(() => {
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [allow, newer, error, editing]);

  const one = items.length === 1;
  const chosen = items.filter((i) => picked.has(i.path));
  const look = chosen.filter(doubtful);
  const uncompared = chosen.filter((i) => i.edited || !i.check);      // the AI's words were not about this text
  const stopped = chosen.filter((i) => i.stops.length);

  async function run(words, work) {
    setError("");
    setBusy(words);
    try {
      await work();
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy("");
    }
  }

  const send = () => run("Sending to GitHub…", async () => {
    ask.sending = true; // Stop and leaving the chat can't call this back, so the chat waits for the result
    let got;
    try {
      got = await sendChange(boxId, {
        title: ask.title,
        note: chosen.map((i) => (chosen.length > 1 && i.note ? `${baseName(i.path)}: ${i.note}` : i.note)).filter(Boolean).join("\n\n").slice(0, 8000),
        by_ai: byAi,
        files: chosen.map((i) => ({ path: i.path, sha: i.sha, content: i.content, personal_ok: i.personal.length > 0 })),
      });
    } finally {
      ask.sending = false;
    }
    if (got.status === "sent") return ask.finish({ sent: { full_name: got.full_name, number: got.number, files: got.files }, items: chosen });
    if (!aliveRef.current) return;
    if (got.status === "need_write") {
      if (!String(got.url).startsWith("https://github.com/apps/")) throw new Error("The server gave a wrong address for GitHub.");
      setAllow(got.url);
    } else if (got.status === "changed") {
      setNewer(got.paths);
    } else if (got.status === "stopped") {
      const found = new Map(got.files.map((f) => [f.path, f]));
      setItems((all) => all.map((i) => (found.has(i.path) ? { ...i, stops: found.get(i.path).stops, personal: found.get(i.path).personal } : i)));
    } else {
      throw new Error([got.reason, ...(got.files || []).map((f) => `${baseName(f.path)}: ${f.reason}`)].filter(Boolean).join(" "));
    }
  });

  const takeText = (item, content) => run("Checking your text…", async () => {
    const got = await lookAtChange(boxId, { path: item.path, content });
    if (!aliveRef.current) return;
    if (got.sha !== item.sha) return setNewer([item.path]);
    setItems((all) => all.map((i) => (i === item ? { ...got, note: i.note, ...(got.content === i.content ? { check: i.check, edited: i.edited } : { edited: true }) } : i)));
    setEditing(null);
    setOpen(item.path);
  });

  const again = () => run("Getting the new version…", async () => {
    const { commit } = await checkRepo(boxId);
    const { results } = await copyRepoFiles(boxId, commit, newer);
    if (!aliveRef.current) return;
    const bad = results.find((r) => !["added", "updated", "same"].includes(r.status));
    if (bad) {
      throw new Error(bad.status === "flagged"
        ? `${baseName(bad.path)} has lines that look private. Open the GitHub card of the workforce and choose what to do with them, then ask again.`
        : `${baseName(bad.path)}: ${bad.reason || "It could not be loaded."}`);
    }
    ask.finish({ again: true });
  });

  function toggle(path) {
    setPicked((now) => {
      const next = new Set(now);
      if (!next.delete(path)) next.add(path);
      return next;
    });
  }

  const deny = () => ask.finish({ denied: true, items });
  const editButton = (item, className) => (
    <button type="button" className={className} disabled={!!busy} onClick={() => setEditing(item.path)}>Edit{one ? "" : ` ${baseName(item.path)}`}</button>
  );
  const flags = (item) => (
    <>
      {item.stops.map((f) => <div key={`s${f.line}`} className="rc-flag stop">Line {f.line} looks like {f.label}. Take it out, then send again.</div>)}
      {item.personal.map((f) => <div key={`p${f.line}`} className="rc-flag">Line {f.line} holds {f.label}. Everyone who can see the repository will see it.</div>)}
    </>
  );
  const details = (item) => (editing === item.path
    ? <Editor key={item.path} item={item} busy={!!busy} onCancel={() => setEditing(null)} onDone={(text) => takeText(item, text)} />
    : <><Places item={item} />{flags(item)}{!one && <dl className="rc-facts"><ChangeMarks item={item} /></dl>}{!one && <div className="rc-more">{editButton(item, "btn-bare bx-link")}</div>}</>);

  let body;
  if (newer.length) {
    body = (
      <>
        <div className="ra-title" role="status"><Icon icon={GitPullRequest} size={15} />{newer.length === 1 ? `${baseName(newer[0])} changed on GitHub` : `${countFiles(newer.length)} changed on GitHub`}</div>
        <div className="ra-note">
          There is a newer version than the one {byAi ? "the AI read" : "you looked at"}. Nothing was sent, so nobody's work is lost.
        </div>
        <div className="ra-actions">
          {byAi && <button type="button" className="bx-btn primary" disabled={!!busy} onClick={again}>Get the new version and try again</button>}
          <button type="button" className="bx-btn ghost" disabled={!!busy} onClick={deny}>{byAi ? "Cancel" : "Close"}</button>
        </div>
      </>
    );
  } else if (allow) {
    body = (
      <>
        <div className="ra-title" role="status"><Icon icon={GitPullRequest} size={15} />Exodus can only read so far</div>
        <div className="ra-note">
          To send a change it needs a second permission from you at GitHub, for the repositories you pick. GitHub opens in a new
          tab. Come back here when you are done; your change waits.
        </div>
        <div className="ra-actions">
          <a className={`bx-btn ${wentThere ? "ghost" : "primary"}`} href={allow} target="_blank" rel="noreferrer noopener" onClick={() => setWentThere(true)}>
            {wentThere ? "Open GitHub again" : "Allow changes at GitHub"} <Icon icon={ExternalLink} size={12} className="ico-inline" />
          </a>
          {wentThere && <button type="button" className="bx-btn primary" disabled={!!busy} onClick={() => { setAllow(null); send(); }}>I allowed it, send now</button>}
          <button type="button" className="bx-btn ghost" disabled={!!busy} onClick={() => { setAllow(null); setWentThere(false); }}>Not now</button>
        </div>
      </>
    );
  } else {
    const item = items[0];
    body = (
      <>
        <div className="ra-title" role="status"><Icon icon={GitPullRequest} size={15} />
          {byAi ? `May the AI send ${one ? "this change" : `these ${items.length} changes`}?` : "Send this file to GitHub?"}
        </div>
        <div className="ra-note">{ask.full_name}{one ? `, ${item.path}, ${sizeOf(item)}` : ". Tick what may go. Press a file to see its lines."}</div>
        {one ? details(item) : (
          <ul className="ra-list rc-list">
            {items.map((i) => (
              <li key={i.path}>
                <div className="rc-row">
                  <input type="checkbox" aria-label={`Send ${i.path}`} checked={picked.has(i.path)} disabled={!!busy} onChange={() => toggle(i.path)} />
                  <button type="button" className="btn-bare rc-file" aria-expanded={open === i.path} onClick={() => setOpen(open === i.path ? null : i.path)}>
                    <Icon icon={open === i.path ? ChevronDown : ChevronRight} size={14} />
                    <span className="ra-name">{i.path}</span>
                    <span className={i.stops.length ? "rc-size stop" : "rc-size"}>{i.stops.length ? "can't be sent yet" : sizeOf(i)}</span>
                  </button>
                </div>
                {open === i.path && <div className="rc-open">{details(i)}</div>}
              </li>
            ))}
          </ul>
        )}
        {!editing && (
          <>
            <dl className="rc-facts">
              {one && <ChangeMarks item={item} />}
              {!one && chosen.some((i) => i.check) && (
                <div><dt>What the AI says, compared with the lines</dt>
                  {look.length > 0 && <dd><span className="check-mark care">look at {look.map((i) => baseName(i.path)).join(", ")}</span></dd>}
                  {uncompared.length > 0 && <dd><span className="check-mark none">not compared: {uncompared.map((i) => baseName(i.path)).join(", ")}</span></dd>}
                  {!look.length && !uncompared.length && <dd className="good">fits</dd>}
                </div>
              )}
              {!chosen.some((i) => i.stops.length || i.personal.length) && <div><dt>Keys and private lines</dt><dd className="good">nothing found</dd></div>}
              <div><dt>Goes to</dt><dd>a new branch, as a pull request</dd></div>
            </dl>
            {(ask.failed || []).map((f) => <div key={f.path} className="ra-note">Not changed: {f.path}. {f.reason}</div>)}
            <div className="ra-actions">
              <button type="button" className="bx-btn primary" disabled={!!busy || !chosen.length || stopped.length > 0} onClick={send}>
                {one ? "Approve and send" : chosen.length ? `Approve ${countFiles(chosen.length)}` : "Tick a file"}
              </button>
              {one && editButton(item, "bx-btn ghost")}
              <button type="button" className="bx-btn ghost" disabled={!!busy} onClick={deny}>{byAi ? "Deny" : "Cancel"}</button>
            </div>
          </>
        )}
      </>
    );
  }

  return (
    <section className="ra-card rc-card" ref={cardRef} aria-label={byAi ? "The AI waits for your approval of a change" : "Send a file to GitHub"}>
      {body}
      {!editing && <ReceiptRow receipt={ask.receipt} />}
      {busy && <div className="ra-note" role="status">{busy}</div>}
      {error && <div className="ra-note ra-error" role="alert">{error}</div>}
    </section>
  );
}
