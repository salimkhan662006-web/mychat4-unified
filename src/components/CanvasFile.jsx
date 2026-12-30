// Canvas C4: the workforce file of a canvas. FileBar = which file it is and "Save to file"; SaveToWorkforce = the window
// that saves the canvas as a file of a workforce. The server checks names, secrets and room, the same as for an upload.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { listBoxes } from "../api";

// onSend: only when the workforce has a repository that takes changes. It sends the saved file, so not while it is changed here.
export function FileBar({ file, changed, short, disabled, onSave, onSend }) {
  if (!file) {
    return (
      <span className="cv-file">
        {short && <span>Not in a workforce yet</span>}
        <button type="button" className="cv-btn" disabled={disabled} onClick={onSave}>Save to workforce</button>
      </span>
    );
  }
  const place = `${file.filename} in ${file.box_title}`;
  return (
    <span className="cv-file">
      <span role="status" title={place}>
        {file.ai_off ? "Never sent to AI · " : ""}{changed ? (short ? "Changed · " : "Changed since the last save to the file · ") : ""}{place}
      </span>
      <button type="button" className={`cv-btn ${changed ? "strong" : ""}`} disabled={disabled || !changed} onClick={onSave}>Save to file</button>
      {onSend && <button type="button" className="cv-btn" disabled={disabled || changed} title={changed ? "Save to file first" : undefined} onClick={onSend}>Send to GitHub</button>}
    </span>
  );
}

// `name` = the suggested file name, `boxId` = the workforce chosen at first. onSave(body) answers { status, file }.
export function SaveToWorkforce({ name, boxId, onSave, onClose }) {
  const ref = useRef(null);
  const [boxes, setBoxes] = useState(null);
  const [box, setBox] = useState("");
  const [filename, setFilename] = useState(name);
  const [taken, setTaken] = useState(null); // the file that already has this name: { id, rev, filename }
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let left = false;
    ref.current.showModal(); // the browser keeps the focus inside and closes it with Escape
    listBoxes()
      .then((d) => {
        if (left) return;
        const list = Array.isArray(d) ? d : d.boxes || [];
        setBoxes(list);
        setBox((list.find((b) => b.id === boxId) || list[0])?.id || "");
      })
      .catch((err) => !left && setError(err.message));
    return () => { left = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(body) {
    setError("");
    setBusy(true);
    try {
      const done = await onSave(body);
      if (done.status === "name_taken" || done.status === "conflict") setTaken(done.file);
      else onClose();
    } catch (err) {
      setTaken(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    if (busy || !box || !filename.trim()) return;
    save(taken ? { file_id: taken.id, file_rev: taken.rev } : { box_id: box, filename: filename.trim() });
  }

  return createPortal(
    <dialog ref={ref} className="cv-dialog" aria-labelledby="cv-dialog-title" onCancel={(e) => busy && e.preventDefault()} onClose={onClose}>
      <form onSubmit={submit}>
        <h2 id="cv-dialog-title">Save to a workforce</h2>
        {boxes && !boxes.length ? (
          <p>You have no workforce yet. Make one on the Workforce page first, then come back to this canvas.</p>
        ) : (
          <>
            <label>
              Workforce
              <select value={box} disabled={!boxes || busy || !!taken} onChange={(e) => setBox(e.target.value)}>
                {!boxes && <option value="">Loading…</option>}
                {(boxes || []).map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
              </select>
            </label>
            <label>
              File name
              <input value={filename} maxLength={120} disabled={busy || !!taken} autoComplete="off" spellCheck={false} onChange={(e) => setFilename(e.target.value)} />
            </label>
            {!taken && <p>Passwords, keys and personal numbers are refused, as with every file.</p>}
          </>
        )}
        {taken && <p className="bad" role="alert">This workforce already has a file called {taken.filename}. Replacing it removes its old text. Its lines, groups and routes stay.</p>}
        {error && <p className="bad" role="alert">{error}</p>}
        <div className="cv-dialog-actions">
          {taken ? (
            <button type="button" className="cv-btn" disabled={busy} onClick={() => setTaken(null)}>Use another name</button>
          ) : (
            <button type="button" className="cv-btn" disabled={busy} onClick={onClose}>Cancel</button>
          )}
          {boxes?.length !== 0 && (
            <button type="submit" className="cv-btn strong" disabled={busy || !box || !filename.trim()}>
              {busy ? "Saving…" : taken ? "Replace that file" : "Save"}
            </button>
          )}
        </div>
      </form>
    </dialog>,
    document.querySelector(".app-root") || document.body
  );
}
