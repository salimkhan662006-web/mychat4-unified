// Exodus step 3: sends a file of a workforce to the connected repository. First where to, then the same card as for a
// change of the AI (RepoChange.jsx), then the pull request. The server reads the text of the file itself.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import RepoChange from "./RepoChange";
import SentCard from "./SentCard";
import { lookAtChange } from "../api";

export default function SendToGithub({ boxId, file, repoName, onClose }) {
  const ref = useRef(null);
  const [path, setPath] = useState(file.filename);
  const [ask, setAsk] = useState(null);
  const [sent, setSent] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { ref.current.showModal(); }, []);

  async function submit(e) {
    e.preventDefault();
    if (busy || !path.trim()) return;
    setError("");
    setBusy(true);
    try {
      const item = await lookAtChange(boxId, { path: path.trim(), file_id: file.id });
      if (!ref.current) return; // closed meanwhile
      setAsk({
        boxId, full_name: item.full_name, title: "", byAi: false, items: [item], failed: [], changed: [],
        finish: (choice) => (choice.sent ? setSent(choice.sent) : ref.current?.close()),
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <dialog ref={ref} className="cv-dialog rc-dialog" aria-labelledby="rc-dialog-title" onCancel={(e) => ask?.sending && e.preventDefault()} onClose={onClose}>
      <h2 id="rc-dialog-title">{sent ? "Your file is on GitHub" : "Send to GitHub"}</h2>
      {sent ? (
        <>
          <p>It waits there as a pull request. Your main branch has not changed: you merge it on GitHub, or close it.</p>
          <SentCard sent={sent} />
          <div className="cv-dialog-actions rc-end"><button type="button" className="cv-btn" onClick={() => ref.current.close()}>Close</button></div>
        </>
      ) : ask ? <RepoChange ask={ask} /> : (
        <form onSubmit={submit}>
          <label>
            Folder and name in {repoName}
            <input value={path} maxLength={300} disabled={busy} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setPath(e.target.value)} />
          </label>
          <p>You see every line before anything is sent.</p>
          {error && <p className="bad" role="alert">{error}</p>}
          <div className="cv-dialog-actions">
            <button type="button" className="cv-btn" disabled={busy} onClick={() => ref.current.close()}>Cancel</button>
            <button type="submit" className="cv-btn strong" disabled={busy || !path.trim()}>{busy ? "Looking…" : "Review"}</button>
          </div>
        </form>
      )}
    </dialog>,
    document.querySelector(".app-root") || document.body
  );
}
