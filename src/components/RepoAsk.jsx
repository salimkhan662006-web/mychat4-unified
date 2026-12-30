// Exodus step 2c: a question that needs files the AI may not see yet waits for this card: Approve, Deny, or Pick from the
// list. The answer is written once, after the choice. The app finds files the person named; the AI asks for others, knowing
// only their names (2d). Nothing is copied, and no AI sees what is inside, before the person says so. ask.finish({ approved, notes }) lets the question go on (App.jsx askForFiles).
import { useEffect, useRef, useState } from "react";
import { FolderLock } from "lucide-react";
import Icon from "./Icon";
import FlagList from "./FlagList";
import { baseName, copyAll, folderOf } from "../repoPick";
import { changeRepo, copyRepoFiles, denyRepoFiles, getBoxRepo, rescanBoxLines } from "../api";

const WHY = { ai: "the AI asks for it", question: "you named it", words: "its name fits your question" };
const files = (n) => `${n} file${n === 1 ? "" : "s"}`;
const NAMED = 3;
const names = (paths) => paths.slice(0, NAMED).map(baseName).join(", ") + (paths.length > NAMED ? ` and ${paths.length - NAMED} more` : "");

export default function RepoAsk({ ask }) {
  const { boxId } = ask;
  const [picked, setPicked] = useState(null); // a Set while "Pick from the list" is open
  const [busy, setBusy] = useState("");
  const [flagged, setFlagged] = useState([]);
  const [error, setError] = useState("");
  const [some, setSome] = useState(false); // some files were approved, others still wait
  const soFar = useRef({ approved: [], notes: [] }); // what was approved on this card, over all presses
  const cardRef = useRef(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const picking = picked !== null;
  const waiting = flagged.length > 0;
  // The card grows with the list: keep its buttons on the screen.
  useEffect(() => {
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [picking, waiting, error]);

  function goOn(note) {
    const { approved, notes } = soFar.current;
    ask.finish({
      approved,
      notes: [...(approved.length ? [`You let the AI see ${names(approved)}.`] : []), ...notes, ...(note ? [note] : [])],
    });
  }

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
      copy: (group) => copyRepoFiles(boxId, ask.commit, group, hide),
      shouldStop: () => !aliveRef.current,
    });
    if (got.done) rescanBoxLines(boxId).catch((err) => console.warn("Re-scan after copying failed:", err.message)); // the answer does not wait for it
    if (!aliveRef.current) return;
    soFar.current.approved = [...new Set([...soFar.current.approved, ...got.donePaths])];
    soFar.current.notes.push(...got.skipped.map((x) => `${baseName(x.name)} was not copied: ${x.reason}`));
    setSome(soFar.current.approved.length > 0);
    const left = [...flagged.filter((x) => !paths.includes(x.name)), ...got.flagged];
    setFlagged(left);
    if (got.error) throw got.error;
    if (!left.length) goOn();
  });

  const deny = () => run("Saving…", async () => {
    const paths = ask.files.map((f) => f.path);
    let note = `You said no to ${names(paths)}. The app won't ask for ${paths.length === 1 ? "it" : "them"} again; the GitHub card of the workforce can undo that.`;
    try {
      await denyRepoFiles(boxId, paths);
    } catch (err) {
      console.warn("Saving the no failed (non-fatal):", err.message); // the no counts for this answer anyway
      note = `You said no to ${names(paths)}. That could not be saved, so the app may ask again.`;
    }
    goOn(note);
  });

  const leaveOut = (items) => run("Saving your rules…", async () => {
    const { connected } = await getBoxRepo(boxId);
    if (!connected) throw new Error("This workforce is not connected to a repository any more.");
    const rules = items.map((x) => `/${x.name}`).filter((r) => !connected.leave_out.includes(r));
    if (rules.length) await changeRepo(boxId, { leave_out: [...connected.leave_out, ...rules] });
    if (!aliveRef.current) return;
    const left = flagged.filter((x) => !items.includes(x));
    setFlagged(left);
    if (!left.length) goOn();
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

  const n = ask.files.length;
  const byAi = ask.files.some((f) => f.why === "ai");
  const without = (
    <button type="button" className="bx-btn ghost" disabled={!!busy} onClick={() => goOn()}>
      {some ? "Answer with the rest" : "Answer without"}
    </button>
  );

  return (
    <section className="ra-card" ref={cardRef} aria-label="The AI waits for your approval">
      {waiting ? (
        <>
          <FlagList items={flagged} busy={!!busy} onHide={(items) => approve(items.map((x) => x.name), true)} onLeaveOut={leaveOut} />
          <div className="ra-actions">{without}</div>
        </>
      ) : (
        <>
          <div className="ra-title" role="status"><Icon icon={FolderLock} size={15} />{n === 1 ? "May the AI see this file?" : `May the AI see these ${n} files?`}</div>
          <div className="ra-note">
            {byAi
              ? `The AI asks for ${n === 1 ? "it" : "them"} to answer you. It knows the ${n === 1 ? "name" : "names"}, but not what is inside.`
              : `Your question may need ${n === 1 ? "it" : "them"}, and the AI has not seen what is inside.`}
            {" "}{n === 1 ? "It is" : "They are"} in {ask.full_name}. The answer comes after you choose.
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
            {error && without}
          </div>
        </>
      )}
      {busy && <div className="ra-note" role="status">{busy}</div>}
      {error && <div className="ra-note ra-error" role="alert">{error}</div>}
    </section>
  );
}
