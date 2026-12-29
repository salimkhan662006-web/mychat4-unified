// Technical files section of the Box panel (K3).
// Upload text/code/PDF files into a box, see what is stored, delete files.
// Only extracted text is kept on the server, never the original file.
import { useState, useEffect, useRef } from "react";
import { FileText, TriangleAlert } from "lucide-react";
import { listBoxFiles, uploadBoxFile, deleteBoxFile, setBoxFileAiOff, rescanBoxLines, getBoxUse } from "../api";
import { fileUseText } from "../routeKinds";
import { planUploads, roomFor, uploadAll } from "../boxUpload";
import Icon from "./Icon";
import { confirmDialog } from "../confirm";

// No `accept` filter on the input on purpose: phones hide files whose type they
// don't know (.py, .jsx...), so the picker looked empty. boxUpload.js checks the type instead.
const PLAN_NAMES = { trial: "Trial", subscriber: "Subscriber" };
const SKIPPED_SHOWN = 8;
const FLAGS_SHOWN = 6;

function formatChars(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M chars`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k chars`;
  return `${n} chars`;
}

export default function BoxFiles({ boxId, onError, onChanged, onOpenFile }) {
  const [files, setFiles] = useState([]);
  const [limits, setLimits] = useState(null);
  const [use, setUse] = useState({}); // IM-5b: file id -> how often your answers cite it
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(null); // Canvas C4: id of the file on its way to the canvas
  const [switching, setSwitching] = useState(null); // id of the file whose "Never send to AI" is being changed
  const [progress, setProgress] = useState(null); // { n, total, name } while files are being added
  const [report, setReport] = useState(null); // { added, skipped } after adding files
  const [newOff, setNewOff] = useState(false); // Exodus: add the next files with "Never send to AI" on
  const [flagged, setFlagged] = useState([]); // Exodus: { file, flags, count, canHide, reason, aiOff }; nothing of them is stored
  const inputRef = useRef(null);
  const stopRef = useRef(false);
  const shownBoxRef = useRef(boxId); // an upload that outlives this screen must not write into another workforce's list
  useEffect(() => {
    shownBoxRef.current = boxId;
    return () => {
      shownBoxRef.current = null;
    };
  }, [boxId]);

  async function refresh() {
    const data = await listBoxFiles(boxId);
    if (shownBoxRef.current !== boxId) return;
    setFiles(data.files || []);
    setLimits(data.limits || null);
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFiles([]);
    setLimits(null);
    setUse({});
    setFlagged([]);
    // A bonus: without it the list only misses "cited in N answers".
    getBoxUse(boxId)
      .then((u) => {
        if (!cancelled) setUse(Object.fromEntries((u.files || []).map((x) => [x.id, x])));
      })
      .catch((err) => console.warn("Use counts unavailable:", err.message));
    listBoxFiles(boxId)
      .then((data) => {
        if (cancelled) return;
        setFiles(data.files || []);
        setLimits(data.limits || null);
      })
      .catch((err) => {
        if (!cancelled) onError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [boxId]);

  function handleFiles(e) {
    const picked = Array.from(e.target.files || []);
    if (inputRef.current) inputRef.current.value = "";
    if (picked.length) addFiles(picked.map((file) => ({ file, aiOff: newOff })));
  }

  // Exodus: the person's choice for flagged files. Hiding sends them again; leaving out only forgets them here.
  function hideAndAdd(items) {
    if (busy) return;
    setFlagged((all) => all.filter((x) => !items.includes(x)));
    addFiles(items, true);
  }

  function leaveOut(items) {
    setFlagged((all) => all.filter((x) => !items.includes(x)));
  }

  // items: { file, aiOff }. hide = the person chose to hide the flagged lines of these files.
  async function addFiles(items, hide = false) {
    if (busy) return;
    onError("");
    setReport(null);
    const offOf = new Map(items.map((x) => [x.file, x.aiOff]));
    const { send, skipped } = planUploads(items.map((x) => x.file), limits);
    if (!send.length) {
      setReport({ added: 0, skipped });
      return;
    }
    const many = send.length > 1;
    stopRef.current = false;
    setBusy(true);
    try {
      const result = await uploadAll(send, {
        upload: (file) => uploadBoxFile(boxId, file, { scan: !many, aiOff: offOf.get(file), hide }),
        onProgress: (n, total, name) => setProgress({ n, total, name }),
        shouldStop: () => stopRef.current,
      });
      if (shownBoxRef.current === boxId) {
        setReport({ added: result.added, skipped: [...skipped, ...result.skipped] });
        setFlagged((all) => [...all, ...result.flagged.map((x) => ({ ...x, aiOff: offOf.get(x.file) }))]);
      }
      if (many && result.added) {
        setProgress({ scanning: true });
        // The files are stored either way; "Re-scan files" in the Lines card does the same by hand.
        await rescanBoxLines(boxId).catch((err) => console.warn("Re-scan after adding files failed:", err.message));
      }
      await refresh();
      if (result.added && onChanged && shownBoxRef.current === boxId) onChanged();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function openFile(file) {
    if (opening) return;
    onError("");
    setOpening(file.id);
    try {
      await onOpenFile(boxId, file.id);
    } catch (err) {
      onError(err.message);
    } finally {
      setOpening(null);
    }
  }

  // SEC-2 part 4: switching the protection on happens at once; taking it off asks first.
  async function changeAiOff(file, off) {
    if (switching) return;
    onError("");
    setSwitching(file.id);
    try {
      if (!off && !(await confirmDialog({
        title: "Let the AI read this file again?",
        message: `Parts of "${file.filename}" that match your questions can then be sent to an AI provider.`,
        cancelLabel: "Keep it off",
        confirmLabel: "Let the AI read it",
        danger: false,
      }))) return;
      const done = await setBoxFileAiOff(boxId, file.id, off);
      if (shownBoxRef.current === boxId) setFiles((all) => all.map((f) => (f.id === file.id ? { ...f, ai_off: done.ai_off } : f)));
    } catch (err) {
      onError(err.message);
    } finally {
      setSwitching(null);
    }
  }

  async function handleDelete(file) {
    const ok = await confirmDialog({
      title: "Remove this file?",
      message: `"${file.filename}" will be removed from this workforce, together with its lines. This can't be undone.${file.ai_off ? " If you opened it in a canvas, that canvas stays, and the AI can then work on it." : ""}`,
      confirmLabel: "Remove file",
    });
    if (!ok) return;
    onError("");
    try {
      await deleteBoxFile(boxId, file.id);
      await refresh();
      if (onChanged) onChanged();
    } catch (err) {
      onError(err.message);
    }
  }

  const canHideAll = flagged.filter((x) => x.canHide);
  const full = limits && roomFor(limits) === 0;
  const boxFull = limits && limits.max_box_files !== undefined && limits.used_box_files >= limits.max_box_files;

  return (
    <>
      <div className="bx-section-label">
        Technical files{" "}
        {limits && (
          <span className="bx-counter-inline">
            This workforce: {files.length}
            {limits.max_box_files !== undefined ? ` / ${limits.max_box_files}` : ""} files · Account:{" "}
            {limits.used_files} / {limits.max_files} files · {formatChars(limits.used_chars)} of{" "}
            {formatChars(limits.max_chars)}
            {PLAN_NAMES[limits.plan] ? ` · ${PLAN_NAMES[limits.plan]}` : ""}
          </span>
        )}
      </div>
      <div className="bx-hint">
        Text, code and text PDFs (.txt .md .py .js .jsx .json .csv and more). The AI reads only the parts that
        match your question. Only the text is kept, never the original file. If a line looks like a password, a key or a
        personal detail, nothing is saved until you choose to hide that line or leave the file out. Files that hold keys,
        such as .env, are never taken in. You can pick several files at once. With "Never send to AI" a file stays here for
        you, but the AI gets neither its text nor its name. What older answers already say about it stays in those chats.
      </div>

      {full && (
        <div className="bx-muted">
          {boxFull
            ? `This workforce holds ${limits.used_box_files} of ${limits.max_box_files} files. Remove one to add another.`
            : `Your account holds ${limits.used_files} of ${limits.max_files} files across all workforces. Remove a file in any workforce to add a new one here.`}
        </div>
      )}
      {loading && <div className="bx-muted">Loading files…</div>}
      {!loading && files.length === 0 && <div className="bx-muted">No files yet.</div>}

      {files.map((f) => (
        <div key={f.id} className="bx-row" style={{ cursor: "default" }}>
          <span className="bx-row-icon"><Icon icon={FileText} size={16} /></span>
          <div className="bx-row-text">
            <div className="bx-row-title">{f.filename}</div>
            <div className="bx-row-meta">
              {formatChars(f.char_count)} · {f.chunk_count} part{f.chunk_count === 1 ? "" : "s"}
              {f.hidden_lines > 0 && ` · ${f.hidden_lines} line${f.hidden_lines === 1 ? "" : "s"} hidden`}{fileUseText(use[f.id])}
            </div>
            {f.ai_off !== undefined && (
              <label className="bx-ai-off">
                <input type="checkbox" checked={f.ai_off} disabled={switching === f.id} onChange={(e) => changeAiOff(f, e.target.checked)} />
                Never send to AI
              </label>
            )}
          </div>
          {onOpenFile && !/\.pdf$/i.test(f.filename) && (
            <button type="button" className="bx-link bx-file-open" disabled={!!opening} onClick={() => openFile(f)}>
              {opening === f.id ? "Opening…" : "Open in canvas"}
            </button>
          )}
          <button type="button" className="btn-bare bx-link danger" onClick={() => handleDelete(f)}>
            Remove
          </button>
        </div>
      ))}

      {flagged.length > 0 && (
        <div className="bx-flags">
          <div className="bx-flags-title" role="status">
            <Icon icon={TriangleAlert} size={15} />
            {flagged.length === 1 ? "1 file is waiting for you" : `${flagged.length} files are waiting for you`}
          </div>
          <div className="bx-flags-note">
            Some lines look like a password, a key or a personal detail. Nothing was saved, and the AI has not seen
            {flagged.length === 1 ? " it" : " them"}. Hiding a line puts "[line hidden by Exodus]" in its place.
          </div>
          {flagged.map((x, i) => (
            <div key={i} className="bx-flag">
              <div className="bx-flag-text">
                <div className="bx-flag-name">{x.file.name}</div>
                {x.flags.slice(0, FLAGS_SHOWN).map((f) => <div key={f.line} className="bx-flag-line">Line {f.line}: {f.label}</div>)}
                {x.count > FLAGS_SHOWN && <div className="bx-flag-line">and {x.count - Math.min(FLAGS_SHOWN, x.flags.length)} more</div>}
                {!x.canHide && x.reason && <div className="bx-flag-line">{x.reason}</div>}
              </div>
              <div className="bx-flag-actions">
                {x.canHide && (
                  <button type="button" className="bx-btn primary small" disabled={busy} onClick={() => hideAndAdd([x])}>
                    {x.count === 1 ? "Hide the line" : `Hide the ${x.count} lines`}
                  </button>
                )}
                <button type="button" className="bx-btn ghost small" disabled={busy} onClick={() => leaveOut([x])}>Leave out</button>
              </div>
            </div>
          ))}
          {flagged.length > 1 && (
            <div className="bx-flag-actions all">
              {canHideAll.length > 1 && (
                <button type="button" className="bx-btn ghost small" disabled={busy} onClick={() => hideAndAdd(canHideAll)}>
                  Hide the lines in {canHideAll.length === flagged.length ? "all" : "these"} {canHideAll.length} files
                </button>
              )}
              <button type="button" className="bx-btn ghost small" disabled={busy} onClick={() => leaveOut(flagged)}>Leave all out</button>
            </div>
          )}
        </div>
      )}

      <label className="bx-ai-off bx-new-off">
        <input type="checkbox" checked={newOff} disabled={busy} onChange={(e) => setNewOff(e.target.checked)} />
        Add new files with "Never send to AI" on
      </label>
      <div className="bx-save-row" style={{ marginTop: 8 }}>
        <label className={`bx-btn primary ${busy || full ? "disabled" : ""}`} style={{ opacity: busy || full ? 0.4 : 1 }}>
          {busy ? "Adding…" : "+ Add files"}
          <input
            ref={inputRef}
            type="file"
            multiple
            onChange={handleFiles}
            disabled={busy || full}
            style={{ display: "none" }}
          />
        </label>
        {progress && !progress.scanning && progress.total > 1 && (
          <button className="bx-btn ghost small" onClick={() => { stopRef.current = true; }}>Stop</button>
        )}
      </div>
      {progress && (
        <div className="bx-muted" role="status">
          {progress.scanning
            ? "Looking for links between the files…"
            : progress.total > 1
              ? `Adding ${progress.n} of ${progress.total}: ${progress.name}`
              : `Reading and indexing ${progress.name}…`}
        </div>
      )}
      {report && !busy && (report.skipped.length > 0 || report.added > 1) && (
        <div className="bx-upload-report" role="status">
          <div>
            {report.added} file{report.added === 1 ? "" : "s"} added
            {report.skipped.length ? `, ${report.skipped.length} not added:` : "."}
          </div>
          {report.skipped.slice(0, SKIPPED_SHOWN).map((s, i) => (
            <div key={i} className="bx-upload-skip"><b>{s.name}</b>: {s.reason}</div>
          ))}
          {report.skipped.length > SKIPPED_SHOWN && (
            <div className="bx-upload-skip">and {report.skipped.length - SKIPPED_SHOWN} more</div>
          )}
        </div>
      )}
    </>
  );
}