// Canvas C1: the pane next to the chat. An editor, the preview, saved versions, Copy and Download.
// Below 981px it covers the screen (canvas.css). It never runs the code itself: see CanvasPreview.jsx and CanvasPython.jsx.
// Typing is saved by canvasSaver.js, which outlives this screen.
// Canvas C3: the AI works on the server and App.jsx runs the request. This pane saves first and locks the text
// (prepareForAi), shows the result (reload), what changed, Undo, and the box for selected lines.
// SEC-2 part 4: an AI change arrives as `suggestion` and waits here for Apply, Try it first or Discard. codeCheck.js looks
// at code the AI wrote, and at everything that is copied or downloaded.
// Canvas C4: a canvas can belong to a workforce file (doc.file). The canvas saves itself; the FILE changes only on
// "Save to file" or in the "Save to a workforce" window (CanvasFile.jsx).
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronDown, Download, MoreHorizontal, Undo2, X } from "lucide-react";
import Icon from "./Icon";
import { CopyButton } from "./Markdown";
import CanvasPreview from "./CanvasPreview";
import CanvasPython from "./CanvasPython";
import CanvasAsk from "./CanvasAsk";
import CanvasProgress from "./CanvasProgress";
import CodeWarnings from "./CodeWarnings";
import { FileBar, SaveToWorkforce } from "./CanvasFile";
import SendToGithub from "./SendToGithub";
import { confirmDialog } from "../confirm";
import { applyCanvasSuggestion, deleteCanvas, getCanvas, getCanvasVersion, loadCanvasFromFile, renameCanvas, restoreCanvas, saveCanvasToFile } from "../api";
import { canPreview, canRunPython, fileNameFor, kindLabel, sourceLabel, timeLabel, workforceNameFor } from "../canvasKinds";
import { appliesAtOnce, setAppliesAtOnce, suggestsText } from "../canvasAsk";
import { checkCode } from "../codeCheck";
import { findSecret } from "../secretCheck";
import { forgetSaver, leaveSaver, saverFor } from "../canvasSaver";
import { AcentVersions } from "./AcentParts";
import { useIsMobile } from "../useIsMobile";
import { useLook } from "../useLook";
import { useRepoName } from "../useRepoName";

const lookedAt = new Set(); // canvases whose first look was closed with OK; it doesn't come back on every opening

function useOutside(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => !ref.current?.contains(e.target) && close();
    const esc = (e) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, close]);
  return ref;
}

function Status({ save, onRetry }) {
  const words = { saved: "Saved", dirty: "Not saved yet", saving: "Saving…", conflict: "Not saved" };
  if (save.status === "error") {
    return (
      <span className="cv-status bad" role="status">
        <span>{save.message}</span>
        <button type="button" className="cv-btn" onClick={onRetry}>Try again</button>
      </span>
    );
  }
  return <span className="cv-status" role="status">{words[save.status] || ""}</span>;
}

// ref: { id, version(), prepareForAi(), reload() }. `job` = the AI is working on THIS canvas. `aiBusy` = something else is
// running, so no new request now. `changes` = { version, at }: show what that version changed. `aiNote` = the last
// result in words, for phones, where the chat is covered.
export default function CanvasPanel({ ref, canvasId, boxId, onClose, onChanged, onDeleted, job, aiBusy, onAsk, onStop, changes, aiNote, onAiNoteRead, suggestion, onSuggestionDone }) {
  const full = useIsMobile("(max-width: 980px)");
  const columns = useLook() === "acentxe" && !full; // the versions are columns under the code, not a menu
  const [doc, setDoc] = useState(null); // as loaded; the text being edited lives in the saver and the editor
  const [opened, setOpened] = useState(null); // its saver, once loaded
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [save, setSave] = useState({ status: "saved", message: "", version: 1 });
  // { n, content } while an older version is shown; with { before, places } while the changes of a version are shown;
  // with { before, suggested } while a change of the AI waits for Apply (n is then the version it would change)
  const [old, setOld] = useState(null);
  const [lines, setLines] = useState(null); // { first, last } selected in the code
  const [bar, setBar] = useState(null); // the place in the second row for the buttons of the preview
  const [askHost] = useState(() => {
    if (full) return null;
    const host = document.createElement("div");
    host.className = "cv-ask-float";
    return host;
  });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [wrap, setWrap] = useState(full);
  const [secretSeen, setSecretSeen] = useState(null); // the key whose line was closed with OK
  const [warn, setWarn] = useState(null); // { lead, found }: what codeCheck.js found
  const [atOnce, setAtOnce] = useState(appliesAtOnce);
  const [saveTo, setSaveTo] = useState(false); // the "Save to a workforce" window
  const [sending, setSending] = useState(false); // Exodus step 3: the "Send to GitHub" window
  const repoName = useRepoName(doc?.file?.box_id);
  const [naming, setNaming] = useState(null);
  const [tab, setTab] = useState("code"); // code | preview. Always code first: nothing runs before the person asks
  const [shown, setShown] = useState(0); // goes up when another text is put on the screen, so the preview starts again
  const [ranAt, setRanAt] = useState(-1); // the `shown` for which Python output is kept while the code is on the screen
  const [editorState, setEditorState] = useState("loading"); // loading | ready | failed
  const saverRef = useRef(null);
  const editorRef = useRef(null);
  const hostRef = useRef(null);
  const wrapRef = useRef(wrap);
  const seqRef = useRef(0); // the newest click wins when versions load slowly
  const working = !!job;
  const lockedRef = useRef(false);
  const onAskRef = useRef(onAsk);
  useEffect(() => { onAskRef.current = onAsk; });
  const closeVersions = useCallback(() => setVersionsOpen(false), []);
  const closeMore = useCallback(() => setMoreOpen(false), []);
  const versionsRef = useOutside(versionsOpen, closeVersions);
  const moreRef = useOutside(moreOpen, closeMore);

  // Load the canvas. (App gives this component key={canvasId}, so an id never changes here.)
  useEffect(() => {
    let left = false;
    let saver = null;
    import("../canvasEditor").catch(() => {}); // already on its way while the text loads
    getCanvas(canvasId)
      .then((loaded) => {
        if (left) return;
        saver = saverFor(loaded);
        saverRef.current = saver;
        saver.listener = (s) => setSave(s);
        setSave({ status: saver.status, message: saver.message, version: saver.version, rev: saver.rev });
        setDoc(loaded);
        setOpened(saver);
        if (loaded.version === 1 && loaded.versions?.[0]?.source === "ai" && !lookedAt.has(loaded.id)) warnAbout("Look at this before you use it on your own website:", loaded.content, loaded.lang);
      })
      .catch((err) => !left && setLoadError(err.message));
    return () => {
      left = true;
      if (saver) leaveSaver(saver);
    };
  }, [canvasId, attempt]);

  // The editor goes in once the text is here and its place is on the screen.
  useEffect(() => {
    if (!opened) return;
    let left = false;
    let editor = null;
    import("../canvasEditor")
      .then((code) => {
        if (left) return;
        editor = code.makeEditor({
          parent: hostRef.current,
          text: opened.text,
          lang: opened.lang,
          wrap: wrapRef.current,
          readOnly: lockedRef.current,
          askHost,
          onLines: setLines,
          onChange: (text) => opened.edit(text),
          onSave: () => opened.flush(),
        });
        editorRef.current = editor;
        setEditorState("ready");
        if (window.matchMedia("(hover: hover)").matches) editor.focus();
      })
      .catch((err) => {
        console.warn("Canvas editor failed:", err.message);
        if (!left) setEditorState("failed");
      });
    return () => {
      left = true;
      editor?.destroy();
      editorRef.current = null;
    };
  }, [opened, askHost]);

  // While the AI works, the text can't be edited: its answer is made for exactly this text.
  useEffect(() => {
    lockedRef.current = working;
    editorRef.current?.lock(working || !!old);
  }, [working, old]);

  useImperativeHandle(ref, () => ({
    id: canvasId,
    version: () => saverRef.current?.version,
    text: () => saverRef.current?.text ?? "",
    aiOff: () => (doc?.file?.ai_off ? doc.file.filename : null), // the server refuses it too
    goToLine: (line) => goToLine(line),
    // Saves what was typed and answers the rev the AI will work on. An Error says why it can't start.
    async prepareForAi() {
      const saver = saverRef.current;
      if (!saver || !editorRef.current) throw new Error("The canvas is still opening. Try again in a moment.");
      if (saver.status === "conflict") throw new Error("This canvas was changed somewhere else. Choose which text to keep first.");
      if (old?.suggested) throw new Error("The AI's last suggestion is still open. Press Apply or Discard first, then ask again.");
      if (old && old.n !== saver.version) throw new Error(`You are looking at version ${old.n}. Go back to it or return to the newest first, then ask again.`);
      if (old) backToNewest();
      editorRef.current.lock(true);
      if (await saver.flush()) return saver.rev;
      editorRef.current?.lock(false);
      throw new Error("Your newest text isn't saved yet, so the AI can't work on it. Save it first, then ask again.");
    },
    // Puts the newest saved text on the screen. Answers true when it is another one than before.
    async reload() {
      const saver = saverRef.current;
      if (!saver) {
        setAttempt((n) => n + 1);
        return false;
      }
      const fresh = await getCanvas(canvasId);
      if (saver !== saverRef.current || saver.dirty) return false;
      setDoc(fresh);
      if (fresh.rev === saver.rev) return false;
      warnAbout("Look at this before you use it on your own website:", fresh.content, fresh.lang, saver.text);
      saver.load(fresh);
      seqRef.current += 1;
      setOld(null);
      showText(fresh.content, lockedRef.current);
      onChanged(canvasId, { version: fresh.version, title: fresh.title });
      return true;
    },
  }));

  // "See changes" on a card in the chat, or in the note on a phone.
  useEffect(() => {
    if (!changes || editorState !== "ready") return;
    const start = setTimeout(() => showChanges(changes.version), 0);
    return () => clearTimeout(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changes, editorState]);

  // The columns show every saved version, so the list is read again when there is a new one.
  const missingVersion = columns && doc && save.status === "saved" && save.version !== doc.versions[0]?.n;
  useEffect(() => {
    if (!missingVersion) return;
    let left = false;
    getCanvas(canvasId).then((fresh) => !left && setDoc(fresh)).catch((err) => console.warn("Versions unavailable (non-fatal):", err.message));
    return () => { left = true; };
  }, [missingVersion, save.version, canvasId]);

  // A change of the AI that waits for Apply. It is kept by App.jsx, so closing the canvas doesn't lose it.
  useEffect(() => {
    if (!suggestion || editorState !== "ready") return;
    const start = setTimeout(() => {
      const saver = saverRef.current;
      if (saver.rev !== suggestion.rev || saver.dirty) {
        onSuggestionDone(null);
        setNotice("This canvas was changed after you asked, so the AI's suggestion no longer fits. Ask again.");
        return;
      }
      seqRef.current += 1;
      setNotice("");
      setWarn(null);
      setTab("code");
      setOld({ n: saver.version, content: suggestion.content, before: saver.text, suggested: suggestion });
      showText(suggestion.content, true, saver.text);
    }, 0);
    return () => clearTimeout(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestion, editorState]);

  const suggested = old?.suggested || null;
  const risky = useMemo(() => (suggested ? checkCode(old.content, doc.lang, old.before) : []), [suggested, old, doc]);

  // A key or password in the newest text, looked for whenever the typing pauses.
  const secret = useMemo(() => (opened && save ? findSecret(opened.text) : null), [opened, save]);

  function warnAbout(lead, text, lang, before) {
    const found = checkCode(text, lang, before);
    setWarn(found.length ? { lead, found } : null);
  }

  function applySuggestion() {
    run(async () => {
      const saver = saverRef.current;
      let done;
      try {
        done = await applyCanvasSuggestion(canvasId, suggested.rev, suggested.content, suggested.places);
      } catch (err) {
        if (err.status !== 409) throw err; // it stays open, so Apply can be pressed again
        onSuggestionDone(null);
        backToNewest();
        saver.set("conflict", err.message);
        return;
      }
      saver.load({ content: suggested.content, rev: done.rev, version: done.version });
      setOld(null);
      showText(suggested.content, false);
      onChanged(canvasId, { version: done.version });
      onSuggestionDone({ version: done.version });
      await refresh();
    });
  }

  function dropSuggestion() {
    onSuggestionDone(null);
    backToNewest();
  }

  // "Ask the AI to fix it". On a suggestion: the same request again, without the problem.
  function fixFinding(f) {
    setWarn(null);
    if (!suggested) return onAsk(`On line ${f.line}: ${f.fix}`);
    const again = `${suggested.request.slice(0, 3700)}\n\n${f.fix}`;
    dropSuggestion();
    setTimeout(() => onAskRef.current(again, { lines: suggested.lines }), 0); // after the newest text is back on the screen
  }

  function showChanges(n) {
    const seq = ++seqRef.current;
    run(async () => {
      await saverRef.current.flush();
      const missing = () => { throw new Error(`Version ${n} or the one before it is no longer kept, so the changes can't be shown.`); };
      const [v, before] = await Promise.all([getCanvasVersion(canvasId, n), getCanvasVersion(canvasId, n - 1)])
        .catch((err) => (err.status === 404 ? missing() : Promise.reject(err)));
      if (seq !== seqRef.current || !editorRef.current) return;
      setTab("code");
      setOld({ n, content: v.content, before: before.content });
      showText(v.content, true, before.content);
    });
  }

  async function refresh() {
    const fresh = await getCanvas(canvasId);
    setDoc(fresh);
    return fresh;
  }

  async function run(action) {
    setNotice("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  // Puts another text on the screen: an older version, the newest one, or a restored one.
  function showText(text, readOnly, before) {
    editorRef.current?.show(text, readOnly, before);
    setShown((n) => n + 1);
  }

  function showCode() {
    setRanAt(shown);
    setTab("code");
  }

  function goToLine(line) {
    showCode();
    requestAnimationFrame(() => editorRef.current?.goTo(line)); // after the editor is visible again
  }

  function openVersions() {
    setMoreOpen(false);
    if (versionsOpen) return setVersionsOpen(false);
    setVersionsOpen(true);
    // The list grows while you type, so it is read again each time it opens.
    run(async () => {
      await saverRef.current.flush();
      await refresh();
    });
  }

  function backToNewest() {
    seqRef.current += 1;
    setOld(null);
    showText(saverRef.current.text, false);
  }

  function look(n) {
    setVersionsOpen(false);
    if (n === save.version) {
      if (old) backToNewest();
      return;
    }
    const seq = ++seqRef.current;
    run(async () => {
      const v = await getCanvasVersion(canvasId, n);
      if (seq !== seqRef.current || !editorRef.current) return;
      setOld(v);
      showText(v.content, true);
    });
  }

  // Makes version n the newest again (a new version with its text). Undo is the same thing.
  function goBack(n) {
    run(async () => {
      const saver = saverRef.current;
      if (!(await saver.flush())) {
        backToNewest();
        throw new Error("Your newest text isn't saved yet, so nothing was changed. Save it first, then go back to the older version.");
      }
      let done;
      try {
        done = await restoreCanvas(canvasId, saver.rev, n);
      } catch (err) {
        if (err.status === 409) {
          backToNewest();
          saver.set("conflict", err.message);
          return;
        }
        throw err;
      }
      saver.load(done);
      setOld(null);
      showText(done.content, false);
      onChanged(canvasId, { version: done.version });
      await refresh();
    });
  }

  function settleConflict(mine) {
    run(async () => {
      const newest = await refresh();
      if (mine) {
        await saverRef.current.keepMine(newest);
      } else {
        saverRef.current.load(newest);
        showText(newest.content, false);
      }
    });
  }

  // Canvas C4: saves the canvas to a workforce file. body: {} = its own file, { box_id, filename } = a new one,
  // { file_id, file_rev } = replace exactly that one. Answers { status, file }.
  async function saveToFile(body) {
    const saver = saverRef.current;
    if (!(await saver.flush())) throw new Error("Your newest text isn't saved yet, so the file was not changed. Save it first, then try again.");
    try {
      const done = await saveCanvasToFile(canvasId, { rev: saver.rev, ...body });
      if (done.status === "saved" || done.status === "same") setDoc((d) => ({ ...d, file: done.file }));
      return done;
    } catch (err) {
      if (err.status === 409) saver.set("conflict", err.message);
      throw err;
    }
  }

  function updateFile(body = {}) {
    run(async () => {
      const done = await saveToFile(body);
      if (done.status === "conflict") setDoc((d) => ({ ...d, file: { ...d.file, rev: done.file.rev } }));
    });
  }

  function loadFile() {
    run(async () => {
      const saver = saverRef.current;
      if (!(await saver.flush())) throw new Error("Your newest text isn't saved yet, so nothing was loaded. Save it first, then try again.");
      const done = await loadCanvasFromFile(canvasId, saver.rev);
      saver.load(done);
      setOld(null);
      showText(done.content, false);
      onChanged(canvasId, { version: done.version });
      await refresh();
    });
  }

  function finishNaming(keep) {
    const title = (naming || "").trim();
    setNaming(null);
    if (!keep || !title || title === doc.title) return;
    run(async () => {
      const done = await renameCanvas(canvasId, title);
      setDoc((d) => ({ ...d, title: done.title }));
      onChanged(canvasId, { title: done.title });
    });
  }

  async function remove() {
    setMoreOpen(false);
    const ok = await confirmDialog({
      title: "Delete this canvas?",
      message: `"${doc.title}" and all its versions will be deleted. The chat stays. This can't be undone.`,
      confirmLabel: "Delete canvas",
    });
    if (!ok) return;
    run(async () => {
      await deleteCanvas(canvasId);
      forgetSaver(canvasId);
      onDeleted(canvasId);
    });
  }

  function currentText() {
    return old ? old.content : saverRef.current?.text ?? "";
  }

  function download() {
    setMoreOpen(false);
    const url = URL.createObjectURL(new Blob([currentText()], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileNameFor(old && !suggested ? `${doc.title} v${old.n}` : doc.title, doc.lang);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (!suggested) warnAbout("Downloaded. Check this before you use it outside the canvas:", currentText(), doc.lang);
  }

  function copied() {
    if (!suggested) warnAbout("Copied. Check this before you use it outside the canvas:", currentText(), doc.lang);
  }

  function toggleAtOnce() {
    setAppliesAtOnce(!atOnce);
    setAtOnce(!atOnce);
    setMoreOpen(false);
  }

  function toggleWrap() {
    wrapRef.current = !wrap;
    editorRef.current?.wrap(!wrap);
    setWrap(!wrap);
    setMoreOpen(false);
  }

  const close = (
    <button type="button" className="cv-btn cv-close" onClick={onClose} aria-label={full ? "Back to the chat" : "Close the canvas"} title={full ? "Back to the chat" : "Close the canvas"}>
      {full ? <><Icon icon={ChevronLeft} size={15} /> Chat</> : <Icon icon={X} size={15} />}
    </button>
  );

  if (!doc) {
    return (
      <section className="cv-panel" aria-label="Canvas">
        <div className="cv-head"><span className="cv-title">Canvas</span><span className="cv-space" />{close}</div>
        <div className="cv-empty">
          {loadError ? (
            <>
              <p>{loadError}</p>
              <button type="button" className="cv-btn" onClick={() => { setLoadError(""); setAttempt((n) => n + 1); }}>Try again</button>
            </>
          ) : (
            <p>Opening the canvas…</p>
          )}
        </div>
      </section>
    );
  }

  const ready = editorState === "ready";
  const page = canPreview(doc.lang);
  const python = canRunPython(doc.lang);
  const previewing = (page || python) && tab === "preview";
  const [newest, before] = doc.versions;
  const canUndo = ready && !old && !working && before && newest.source === "ai" && newest.n === save.version && save.status === "saved";
  const mayAsk = ready && !old && save.status !== "conflict" && !doc.file?.ai_off;
  const asked = previewing ? null : lines;
  const file = doc.file;
  const fileBar = (file || boxId) && ( // without a file or a workforce, saving to one is under More
    <FileBar
      file={file}
      changed={!!file && (save.status !== "saved" || save.rev !== file.saved_rev)}
      short={full}
      disabled={!ready || busy || working || !!old || save.status === "conflict"}
      onSave={() => (file ? updateFile() : setSaveTo(true))}
      onSend={file && repoName ? () => setSending(true) : null}
    />
  );
  const decide = suggested && (
    <>
      <span role="status">
        {full && suggested.note && <>{suggested.note} </>}
        <strong>{suggestsText(suggested.places)}</strong> {full ? "Nothing is changed yet." : "Nothing is changed yet. Green would be added, red removed."}
      </span>
      <button type="button" className="cv-btn strong" disabled={busy} onClick={applySuggestion}>Apply</button>
      {(page || python) && !previewing && <button type="button" className="cv-btn" disabled={busy} onClick={() => setTab("preview")}>{full ? "Try it" : "Try it first"}</button>}
      <button type="button" className="cv-btn" disabled={busy} onClick={dropSuggestion}>Discard</button>
    </>
  );
  const dropLines = () => editorRef.current?.dropLines();
  const askBox = (title) => (
    <CanvasAsk
      title={title}
      lines={asked}
      onDropLines={dropLines}
      working={working}
      disabled={aiBusy && !working}
      onStop={onStop}
      onAsk={async (text) => {
        const done = await onAsk(text, { lines: asked });
        if (done) dropLines();
        return done;
      }}
    />
  );
  return (
    <section className="cv-panel" aria-label={`Canvas: ${doc.title}`}>
      <div className="cv-head">
        {full && close}
        {naming === null ? (
          <button type="button" className="cv-title" title="Rename" onClick={() => setNaming(doc.title)}>{doc.title}</button>
        ) : (
          <input
            className="cv-name"
            aria-label="Canvas name"
            autoFocus
            maxLength={80}
            value={naming}
            onChange={(e) => setNaming(e.target.value)}
            onBlur={() => finishNaming(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter") finishNaming(true);
              if (e.key === "Escape") finishNaming(false);
            }}
          />
        )}
        <span className="cv-space" />
        {!columns && <div className="cv-menu-wrap" ref={versionsRef}>
          <button type="button" className="cv-btn" aria-expanded={versionsOpen} disabled={!ready || working || !!suggested} onClick={openVersions}>
            {full ? "v" : "Version "}{old ? old.n : save.version} <Icon icon={ChevronDown} size={13} />
          </button>
          {versionsOpen && (
            <div className="cv-menu cv-versions">
              {doc.versions.map((v) => (
                <button key={v.n} type="button" className={`cv-item ${v.n === (old ? old.n : save.version) ? "on" : ""}`} onClick={() => look(v.n)}>
                  <span>Version {v.n}{v.n === save.version ? " · newest" : ""}</span>
                  <small>{sourceLabel(v)} · {timeLabel(v.created_at)} · {v.char_count.toLocaleString()} characters</small>
                </button>
              ))}
            </div>
          )}
        </div>}
        {!full && <CopyButton text={currentText} className="cv-btn" onCopied={copied} />}
        {!full && <button type="button" className="cv-btn" onClick={download}><Icon icon={Download} size={14} /> Download</button>}
        <div className="cv-menu-wrap" ref={moreRef}>
          <button type="button" className="cv-btn" aria-label="More" title="More" aria-expanded={moreOpen} disabled={working} onClick={() => { setVersionsOpen(false); setMoreOpen(!moreOpen); }}>
            <Icon icon={MoreHorizontal} size={15} />
          </button>
          {moreOpen && (
            <div className="cv-menu">
              {full && <button type="button" className="cv-item" onClick={download}><span>Download</span></button>}
              <button type="button" className="cv-item" onClick={toggleWrap}><span>{wrap ? "Don't wrap long lines" : "Wrap long lines"}</span></button>
              <button type="button" className="cv-item" onClick={toggleAtOnce}>
                <span>{atOnce ? "Let AI changes wait for Apply" : "Apply AI changes at once"}</span>
                <small>{atOnce ? "Now: they are applied at once" : "Now: they wait for you"}</small>
              </button>
              <button type="button" className="cv-item" disabled={!ready || !!old || save.status === "conflict"} onClick={() => { setMoreOpen(false); setSaveTo(true); }}><span>Save to a workforce…</span></button>
              <button type="button" className="cv-item" onClick={() => { setMoreOpen(false); setNaming(doc.title); }}><span>Rename</span></button>
              <button type="button" className="cv-item danger" onClick={remove}><span>Delete canvas</span></button>
            </div>
          )}
        </div>
        {!full && close}
      </div>

      <div className="cv-sub">
        {page || python ? (
          <div className="cv-tabs" role="group" aria-label="Show the canvas as">
            <button type="button" className={`cv-btn ${previewing ? "on" : ""}`} aria-pressed={previewing} onClick={() => setTab("preview")}>{python ? "Output" : "Preview"}</button>
            <button type="button" className={`cv-btn ${previewing ? "" : "on"}`} aria-pressed={!previewing} onClick={showCode}>Code</button>
          </div>
        ) : (
          <span>{kindLabel(doc.lang)}</span>
        )}
        {working ? <span className="cv-status" role="status"><CanvasProgress job={job} short={full} /></span> : suggested ? <span className="cv-status">Suggestion</span> : old ? <span className="cv-status">Read only</span> : full && canUndo ? null : <Status save={save} onRetry={() => saverRef.current.flush()} />}
        <span className="cv-space" />
        {previewing && !(full && python) && <span className="cv-bar" ref={setBar} />}
        {canUndo && (
          <button type="button" className="cv-btn" disabled={busy} title={`Goes back to version ${before.n}. The AI's version stays in the list.`} onClick={() => goBack(before.n)}>
            <Icon icon={Undo2} size={13} /> {full ? "Undo" : "Undo last AI change"}
          </button>
        )}
        {full && !previewing && <CopyButton text={currentText} className="cv-btn" onCopied={copied} />}
        {!full && fileBar}
      </div>
      {full && fileBar && <div className="cv-sub cv-file-row">{fileBar}</div>}

      {suggested && !full && <div className="cv-banner">{decide}</div>}
      {suggested && risky.length > 0 && <CodeWarnings found={risky} onGoToLine={goToLine} onFix={aiBusy ? null : fixFinding} />}
      {!old && !working && !warn && secret && secret.value !== secretSeen && (
        <CodeWarnings
          found={[{ id: "secret", line: secret.line, title: `this looks like ${secret.label}.`, why: "Take it out before you ask the AI or share this. The app asks you before it is sent." }]}
          onGoToLine={goToLine}
          onClose={() => setSecretSeen(secret.value)}
        />
      )}
      {!old && !working && warn && (
        <CodeWarnings
          found={warn.found}
          lead={warn.lead}
          onGoToLine={goToLine}
          onFix={mayAsk && !aiBusy ? fixFinding : null}
          onClose={() => { lookedAt.add(canvasId); setWarn(null); }}
        />
      )}
      {old && !suggested && (
        <div className="cv-banner">
          <span>
            {old.before === undefined
              ? `You are looking at version ${old.n}.`
              : `What version ${old.n} changed: green was added, red was removed.`}
          </span>
          {old.n !== save.version && <button type="button" className="cv-btn strong" disabled={busy} onClick={() => goBack(old.n)}>Go back to this version</button>}
          <button type="button" className="cv-btn" onClick={backToNewest}>{old.n === save.version ? "Done" : "Return to the newest"}</button>
        </div>
      )}
      {!old && save.status === "conflict" && (
        <div className="cv-banner" role="alert">
          <span>This canvas was changed in another tab or on another device. Your text here is not saved. Only one of the two is kept, so press Copy first if you need both.</span>
          <button type="button" className="cv-btn strong" disabled={busy} onClick={() => settleConflict(false)}>Load the newest</button>
          <button type="button" className="cv-btn" disabled={busy} onClick={() => settleConflict(true)}>Keep mine</button>
        </div>
      )}
      {file && file.rev !== file.known_rev && !old && save.status !== "conflict" && (
        <div className="cv-banner" role="alert">
          <span>The file {file.filename} was replaced somewhere else. Nothing was overwritten. Loading it keeps your text here as an older version.</span>
          <button type="button" className="cv-btn strong" disabled={!ready || busy || working} onClick={loadFile}>Load the newer file</button>
          <button type="button" className="cv-btn" disabled={!ready || busy || working} onClick={() => updateFile({ file_id: file.id, file_rev: file.rev })}>Replace it with yours</button>
        </div>
      )}
      {notice && (
        <div className="cv-banner" role="alert">
          <span>{notice}</span>
          <button type="button" className="cv-btn" onClick={() => setNotice("")}>OK</button>
        </div>
      )}

      {full && aiNote && !working && (
        <div className="cv-banner" role="status">
          <span>{aiNote.text}</span>
          {aiNote.changes && <button type="button" className="cv-btn" onClick={() => { onAiNoteRead(); showChanges(aiNote.changes); }}>See changes</button>}
          <button type="button" className="cv-btn" onClick={onAiNoteRead}>OK</button>
        </div>
      )}

      {python && (previewing || ranAt === shown) && (
        <CanvasPython
          key={`py${shown}`}
          visible={previewing}
          bar={full ? null : bar}
          prepare={() => !old && saverRef.current.flush()}
          getText={currentText}
          onGoToLine={goToLine}
          onFix={mayAsk && !working && !aiBusy ? (f) => onAsk(f.line ? `Fix the error on line ${f.line} of the script.` : "Fix the error the script shows.", { error: f.line ? `${f.last} (line ${f.line})` : f.last }) : null}
        />
      )}
      {page && previewing && (
        <CanvasPreview
          key={shown}
          full={full}
          bar={bar}
          prepare={async () => (old ? true : saverRef.current.flush())}
          getText={currentText}
          onGoToLine={goToLine}
          onFix={mayAsk && !working && !aiBusy ? (l) => onAsk(l.line ? `Fix the error on line ${l.line} of the page.` : "Fix the error the page shows.", { error: l.line ? `${l.text} (line ${l.line})` : l.text }) : null}
        />
      )}
      <div className="cv-editor" ref={hostRef} hidden={previewing}>
        {editorState === "loading" && <p className="cv-wait">Loading the editor…</p>}
        {editorState === "failed" && <p className="cv-wait">The editor couldn't be loaded. Reload the page to try again. Copy and Download still work.</p>}
      </div>
      {columns && (
        <AcentVersions
          versions={doc.versions}
          shown={old ? old.n : save.version}
          waiting={suggested ? suggested.content.length : 0}
          disabled={!ready || working || !!suggested}
          onOpen={look}
        />
      )}
      {suggested && full && <div className="cv-banner cv-suggest-foot">{decide}</div>}
      {askHost && asked && mayAsk && !working && !aiBusy && createPortal(askBox(null), askHost)}
      {full && (mayAsk || working) && askBox(doc.title)}
      {saveTo && (
        <SaveToWorkforce
          name={workforceNameFor(doc.title, doc.lang)}
          boxId={boxId || file?.box_id}
          onSave={saveToFile}
          onClose={() => setSaveTo(false)}
        />
      )}
      {sending && file && <SendToGithub boxId={file.box_id} file={file} repoName={repoName} onClose={() => setSending(false)} />}
    </section>
  );
}
