// Exodus step 2b: a card under an answer when files of the connected repository would have helped, but still wait for
// approval. Approve, Deny, or Pick from the list. No AI is told these names, and nothing is copied before the person says so.
import { useEffect, useRef, useState } from "react";
import { FolderLock } from "lucide-react";
import Icon from "./Icon";
import FlagList from "./FlagList";
import { baseName, copyAll, folderOf } from "../repoPick";
import { changeRepo, copyRepoFiles, denyRepoFiles, getBoxRepo, rescanBoxLines, wantedRepoFiles } from "../api";

const WHY = { question: "you named it", answer: "the answer mentions it", words: "its name fits your question" };
const files = (n) => `${n} file${n === 1 ? "" : "s"}`;

export default function RepoAsk({ boxId, question, answer, onAskAgain }) {
  const [ask, setAsk] = useState(null); // { files: [{ path, why }], near: [path], commit, full_name }
  const [picked, setPicked] = useState(null); // a Set while "Pick from the list" is open
  const [busy, setBusy] = useState("");
  const [flagged, setFlagged] = useState([]);
  const [skipped, setSkipped] = useState([]);
  const [seen, setSeen] = useState(0); // how many files were approved on this card
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState("");
  const cardRef = useRef(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    let current = true;
    wantedRepoFiles(boxId, question, answer)
      .then((got) => current && got.files.length && setAsk(got))
      .catch((err) => console.warn("Looking for more files failed (non-fatal):", err.message)); // the answer is there; this is an extra
    return () => {
      current = false;
      aliveRef.current = false;
    };
  }, [boxId, question, answer]);

  const picking = picked !== null;
  // The card comes after the answer and grows with the list: keep its buttons on the screen.
  useEffect(() => {
    if (ask) cardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [ask, picking]);

  if (!ask) return null;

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

  const approve = (paths, hide = false) => run("Copying and checking…", async () => {
    const got = await copyAll(paths, {
      copy: (some) => copyRepoFiles(boxId, ask.commit, some, hide),
      shouldStop: () => !aliveRef.current,
    });
    if (got.done) await rescanBoxLines(boxId).catch((err) => console.warn("Re-scan after copying failed:", err.message));
    if (!aliveRef.current) return;
    setPicked(null);
    setSeen((n) => n + got.done);
    setSkipped(got.skipped);
    setFlagged((all) => [...all.filter((x) => !paths.includes(x.name)), ...got.flagged]);
    if (got.error) throw got.error;
  });

  const deny = () => run("Saving…", async () => {
    await denyRepoFiles(boxId, ask.files.map((f) => f.path));
    if (aliveRef.current) setDenied(true);
  });

  const leaveOut = (items) => run("Saving your rules…", async () => {
    const { connected } = await getBoxRepo(boxId);
    if (!connected) throw new Error("This workforce is not connected to a repository any more.");
    const rules = items.map((x) => `/${x.name}`).filter((r) => !connected.leave_out.includes(r));
    if (rules.length) await changeRepo(boxId, { leave_out: [...connected.leave_out, ...rules] });
    if (aliveRef.current) setFlagged((all) => all.filter((x) => !items.includes(x)));
  });

  function toggle(path) {
    setPicked((now) => {
      const next = new Set(now);
      if (!next.delete(path)) next.add(path);
      return next;
    });
  }

  const row = (path, why) => (
    <li key={path}>
      <label className="ra-file">
        {picked && <input type="checkbox" checked={picked.has(path)} disabled={!!busy} onChange={() => toggle(path)} />}
        <span className="ra-name">{baseName(path)}</span>
        {folderOf(path) && <span className="ra-folder">{folderOf(path)}/</span>}
        {why && <span className="ra-why">{why}</span>}
      </label>
    </li>
  );

  const answered = seen > 0 || flagged.length > 0 || skipped.length > 0;
  const n = ask.files.length;

  if (denied) {
    return <div className="ra-card ra-quiet" role="status">OK, the AI does not get {n === 1 ? "this file" : "these files"}, and the app won't ask for {n === 1 ? "it" : "them"} again.</div>;
  }

  return (
    <section className="ra-card" ref={cardRef} aria-label="Files that wait for your approval">
      {!answered && (
        <>
          <div className="ra-title"><Icon icon={FolderLock} size={15} />{n === 1 ? "One more file could help" : `${n} more files could help`}</div>
          <div className="ra-note">
            {n === 1 ? "It is" : "They are"} in {ask.full_name}, and the AI has not seen {n === 1 ? "it" : "them"}.
          </div>
          <ul className="ra-list">{ask.files.map((f) => row(f.path, WHY[f.why]))}</ul>
          {picked && ask.near.length > 0 && (
            <>
              <div className="ra-note">More that wait for you, close to {n === 1 ? "it" : "them"}:</div>
              <ul className="ra-list">{ask.near.map((p) => row(p))}</ul>
            </>
          )}
          <div className="ra-actions">
            {picked ? (
              <>
                <button type="button" className="bx-btn primary" disabled={!!busy || !picked.size} onClick={() => approve([...picked])}>
                  {picked.size ? `Approve ${files(picked.size)}` : "Tick a file"}
                </button>
                <button type="button" className="bx-btn ghost" disabled={!!busy} onClick={() => setPicked(null)}>Back</button>
              </>
            ) : (
              <>
                <button type="button" className="bx-btn primary" disabled={!!busy} onClick={() => approve(ask.files.map((f) => f.path))}>Approve</button>
                {n + ask.near.length > 1 && (
                  <button type="button" className="bx-btn ghost" disabled={!!busy} onClick={() => setPicked(new Set(ask.files.map((f) => f.path)))}>Pick from the list</button>
                )}
                <button type="button" className="bx-btn ghost" disabled={!!busy} onClick={deny}>Deny</button>
              </>
            )}
          </div>
        </>
      )}
      {answered && (
        <>
          <FlagList items={flagged} busy={!!busy} onHide={(items) => approve(items.map((x) => x.name), true)} onLeaveOut={leaveOut} />
          {seen > 0 && <div className="ra-title" role="status">The AI can now see {files(seen)} more.</div>}
          {skipped.map((x) => <div key={x.name} className="ra-note">{x.name}: {x.reason}</div>)}
          {seen > 0 && onAskAgain && (
            <div className="ra-actions">
              <button type="button" className="bx-btn primary" disabled={!!busy} title="Asks the same question again; it counts as a new message" onClick={onAskAgain}>Ask again</button>
            </div>
          )}
          {!seen && !flagged.length && !skipped.length && <div className="ra-note">Nothing was shown to the AI.</div>}
        </>
      )}
      {busy && <div className="ra-note" role="status">{busy}</div>}
      {error && <div className="ra-note ra-error" role="alert">{error}</div>}
    </section>
  );
}
