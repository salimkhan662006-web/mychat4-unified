// Workforce page: takes over the main area. List your workforces; inside one you get a
// Projects-style page: a chat input and recent chats on the left, cards for
// Instructions / Notes / Files / Lines on the right.
// (File and component names keep "Box" on purpose: only the words people see say Workforce.)
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { ArrowLeft, X, Package, Check, ChevronDown, ChevronUp, ArrowUp, MessageSquare } from "lucide-react";
import BoxFiles from "./BoxFiles";
import BoxLines from "./BoxLines";
import BoxRepo from "./BoxRepo";
const BoxGraphView = lazy(() => import("./BoxGraphView"));
import Icon from "./Icon";
import { confirmDialog } from "../confirm";
import {
  listBoxes,
  createBox,
  getBox,
  updateBox,
  deleteBox,
  addBoxNote,
  updateBoxNote,
  deleteBoxNote,
  listConversations,
  listBoxGroups,
  getMyPlan,
  getBoxRepo,
} from "../api";
import { press } from "../press";
import NeoGlobe from "./NeoGlobe";
import { useLook } from "../useLook";
import PapierBox from "./PapierBox";
import NeoAccess from "./NeoAccess";
import { AccessTiles, PartTile, RoomTile } from "./AcentWorkforce";
import { Units } from "./AcentParts";

const PLAN_NAMES = { trial: "Trial", subscriber: "Subscriber" };
const MAX_INSTRUCTIONS = 2000;
const MAX_NOTE = 500;
const MAX_NOTES = 50;
const MAX_MESSAGE = 8000;

function timeAgo(iso) {
  const t = new Date(iso).getTime();
  if (!t) return "";
  const mins = Math.floor((Date.now() - t) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days < 30 ? `${days}d ago` : new Date(iso).toLocaleDateString();
}

function Card({ title, sub, open, onToggle, children }) {
  return (
    <div className={`wf-card ${open ? "open" : ""}`}>
      <div className="wf-card-head" {...press(onToggle)}>
        <div className="wf-card-headtext">
          <div className="wf-card-title">{title}</div>
          {sub && <div className="wf-card-sub">{sub}</div>}
        </div>
        <span className="wf-card-caret"><Icon icon={open ? ChevronUp : ChevronDown} size={14} /></span>
      </div>
      {open && <div className="wf-card-body">{children}</div>}
    </div>
  );
}

export default function BoxPanel({ open, onClose, activeBoxId, onUse, onOpenChat, onOpenFile, onBoxDeleted, openTo, onBackToChat, spotlight = null, onClearSpotlight, githubBack = null, onGithubBackDone, sideHost = null }) {
  const look = useLook();
  const kashir = look === "kashirax";
  const neo = look === "neoxa"; // one part at a time, as tabs, with the access record in the column beside it
  const acent = look === "acentxe"; // every part is a tile that shows what is inside
  const Part = acent ? PartTile : Card;
  const sheet = kashir || neo || acent; // these have their own menu, so no bar with Back and Close
  const mark = (id) => (kashir ? <PapierBox id={id} /> : neo ? <span className="nx-mark" aria-hidden="true" /> : <b className="ax-num">{boxes.findIndex((b) => b.id === id) + 1 || ""}</b>);
  const [boxes, setBoxes] = useState([]);
  const [plan, setPlan] = useState(null); // IM-5b: { plan, caps, used }; null until loaded (the server checks the cap anyway)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [openBoxId, setOpenBoxId] = useState(null);
  const [detail, setDetail] = useState(null); // { box, notes }
  const [detailLoading, setDetailLoading] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);

  const [titleDraft, setTitleDraft] = useState("");
  const [instrDraft, setInstrDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  const [noteDraft, setNoteDraft] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [filesVersion, setFilesVersion] = useState(0); // bumps when a file is added or removed

  const [repo, setRepo] = useState(null); // Exodus: { ready, connected }; null = not offered by this server
  const [repoVersion, setRepoVersion] = useState(0); // bumps when files come or go through the GitHub card

  const [tab, setTab] = useState("files"); // NeoXA: the part that is shown
  const [accessVersion, setAccessVersion] = useState(0); // bumps when "Never send to AI" is changed
  const [cards, setCards] = useState({}); // which cards are open: { instructions, notes, files, lines }
  const [chatDraft, setChatDraft] = useState("");
  const [recent, setRecent] = useState([]); // chats that used this workforce
  const [graphOpen, setGraphOpen] = useState(false); // full-page graph view
  const [waiting, setWaiting] = useState(0); // AI group proposals waiting for approval in the open workforce

  // IM-5a: read when the page opens, so clearing the lit-up answer later does not reopen the workforce.
  const spotlightRef = useRef(spotlight);
  useEffect(() => {
    spotlightRef.current = spotlight;
  }, [spotlight]);

  useEffect(() => {
    if (open) {
      refreshList();
      // IM-5a: "Show in graph" opens the workforce straight on its graph, with the answer's files lit up.
      if (openTo) {
        const spot = spotlightRef.current;
        openBox(openTo).then(() => {
          if (spot && spot.boxId === openTo) setGraphOpen(true);
        });
      }
    } else {
      setOpenBoxId(null);
      setDetail(null);
      setError("");
      setChatDraft("");
      setGraphOpen(false);
    }
  }, [open, openTo]);

  async function refreshList() {
    setLoading(true);
    setError("");
    getMyPlan().then(setPlan).catch((err) => console.warn("Plan unavailable (non-fatal):", err.message));
    try {
      setBoxes(await listBoxes());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function openBox(id) {
    setOpenBoxId(id);
    setDetail(null);
    setRecent([]);
    setWaiting(0);
    setRepo(null);
    setCards(githubBack?.boxId === id ? { github: true } : {});
    setTab(githubBack?.boxId === id ? "github" : "files");
    setChatDraft("");
    setError("");
    setDetailLoading(true);
    try {
      const data = await getBox(id);
      setDetail(data);
      setTitleDraft(data.box.title);
      setInstrDraft(data.box.instructions || "");
      setNoteDraft("");
      setEditingNoteId(null);
    } catch (err) {
      setError(err.message);
      setOpenBoxId(null);
    } finally {
      setDetailLoading(false);
    }
    // The GitHub card only shows when the server offers it, or when this workforce is connected already.
    getBoxRepo(id)
      .then(setRepo)
      .catch((err) => console.warn("GitHub connection unavailable (non-fatal):", err.message));
    // Recent chats are a nice-to-have: a failure here is not shown as an error.
    listConversations()
      .then((all) => setRecent((all || []).filter((c) => c.box_id === id).slice(0, 8)))
      .catch((err) => console.warn("Recent chats unavailable (non-fatal):", err.message));
    // Also a nice-to-have: how many group proposals are waiting (shown on the Lines card).
    listBoxGroups(id)
      .then((g) => setWaiting((g.proposals || []).length))
      .catch(() => setWaiting(0));
  }

  function backToList() {
    setGraphOpen(false);
    setOpenBoxId(null);
    setDetail(null);
    setError("");
    refreshList();
  }

  const isOpen = (key) => (neo ? tab === key : !!cards[key]);

  function toggleCard(key) {
    setCards((c) => ({ ...c, [key]: !c[key] }));
  }

  async function handleCreate() {
    if (creating) return;
    setCreating(true);
    setError("");
    try {
      const box = await createBox(newTitle.trim() || "New workforce", "");
      setNewTitle("");
      await openBox(box.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveBox() {
    if (!detail || saving) return;
    setSaving(true);
    setError("");
    try {
      const box = await updateBox(detail.box.id, {
        title: titleDraft.trim() || detail.box.title,
        instructions: instrDraft,
      });
      setDetail((d) => ({ ...d, box }));
      setTitleDraft(box.title);
      setInstrDraft(box.instructions || "");
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteBox() {
    if (!detail) return;
    const ok = await confirmDialog({
      title: "Delete this workforce?",
      message: `"${detail.box.title}" and all its notes, files, lines and groups will be deleted. This can't be undone.`,
      confirmLabel: "Delete workforce",
    });
    if (!ok) return;
    try {
      await deleteBox(detail.box.id);
      onBoxDeleted(detail.box.id);
      backToList();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddNote() {
    const content = noteDraft.trim();
    if (!content || noteBusy || !detail) return;
    setNoteBusy(true);
    setError("");
    try {
      const note = await addBoxNote(detail.box.id, content);
      setDetail((d) => ({ ...d, notes: [...d.notes, note] }));
      setNoteDraft("");
    } catch (err) {
      setError(err.message);
    } finally {
      setNoteBusy(false);
    }
  }

  async function handleSaveNote(noteId) {
    const content = editingText.trim();
    if (!content || noteBusy || !detail) return;
    setNoteBusy(true);
    setError("");
    try {
      const note = await updateBoxNote(detail.box.id, noteId, content);
      setDetail((d) => ({ ...d, notes: d.notes.map((n) => (n.id === noteId ? note : n)) }));
      setEditingNoteId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setNoteBusy(false);
    }
  }

  async function handleDeleteNote(noteId) {
    if (!detail) return;
    setError("");
    try {
      await deleteBoxNote(detail.box.id, noteId);
      setDetail((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== noteId) }));
    } catch (err) {
      setError(err.message);
    }
  }

  function handleStartChat() {
    const text = chatDraft.trim();
    if (!text || !detail) return;
    setChatDraft("");
    onUse(detail.box.id, text);
  }

  if (!open) return null;

  if (graphOpen && detail) {
    return (
      <Suspense fallback={<section className="wf-page"><div className="bx-muted" style={{ padding: 24 }}>Loading graph…</div></section>}>
        <BoxGraphView
          boxId={detail.box.id}
          title={detail.box.title}
          onBack={() => setGraphOpen(false)}
          onError={setError}
          spotlight={spotlight && spotlight.boxId === detail.box.id ? spotlight : null}
          onClearSpotlight={onClearSpotlight}
          onBackToAnswer={onBackToChat}
          onAskMap={(text) => onUse(detail.box.id, text, { askMap: true })}
        />
      </Suspense>
    );
  }

  const dirty =
    detail &&
    (titleDraft.trim() !== detail.box.title || instrDraft.trim() !== (detail.box.instructions || ""));

  const savedInstr = detail ? (detail.box.instructions || "").trim() : "";
  const instrPreview = savedInstr
    ? savedInstr.length > 110 ? savedInstr.slice(0, 110) + "…" : savedInstr
    : "No instructions yet";

  const createRow = (
    <div className="bx-create-row">
      <input
        className="bx-input"
        placeholder="New workforce name"
        value={newTitle}
        maxLength={100}
        onChange={(e) => setNewTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleCreate()}
      />
      <button
        className="bx-btn primary"
        disabled={creating || (plan !== null && boxes.length >= plan.caps.boxes)}
        onClick={handleCreate}
      >
        {creating ? "…" : "+ Create"}
      </button>
    </div>
  );

  const recentChats = detail && (
    <>
      {recent.length === 0 && <div className="bx-muted">No chats yet. Ask something above.</div>}
      {recent.map((c) => (
        <div key={c.id} className="bx-row" {...press(() => onOpenChat(c.id, detail.box.id))}>
          <span className="bx-row-icon"><Icon icon={MessageSquare} size={15} /></span>
          <div className="bx-row-text">
            <div className="bx-row-title">{c.title}</div>
          </div>
          <span className="bx-row-meta">{timeAgo(c.updated_at)}</span>
        </div>
      ))}
    </>
  );

  // The parts of a workforce. Without `detail` nothing of this is drawn.
  const linesForm = detail && (
    <BoxLines
    boxId={detail.box.id}
    version={filesVersion}
    onError={setError}
    onOpenGraph={sideHost || acent ? undefined : () => setGraphOpen(true)}
    onProposalsChange={setWaiting}
    followAi={!!detail.box.follow_ai_lines}
    onFollowAiChange={async (on) => {
      const box = await updateBox(detail.box.id, { follow_ai_lines: on }); // IM-5a
      setDetail((d) => (d && d.box.id === box.id ? { ...d, box } : d));
    }}
  />
  );
  const instructionsCard = detail && (
    <Part
      title="Instructions"
      action="Edit"
      tone="m"
      peek={<p className="ax-text">{savedInstr || "No instructions yet."}</p>}
      sub={instrPreview}
      open={isOpen("instructions")}
      onToggle={() => toggleCard("instructions")}
    >
      <div className="bx-section-label" style={{ marginTop: 0 }}>Name</div>
      <input
        className="bx-input"
        value={titleDraft}
        maxLength={100}
        onChange={(e) => setTitleDraft(e.target.value)}
      />
      <div className="bx-section-label">
        Instructions <span className="bx-counter-inline">{instrDraft.length} / {MAX_INSTRUCTIONS}</span>
      </div>
      <div className="bx-hint">How the AI should behave in chats that use this workforce.</div>
      <textarea
        className="bx-textarea"
        rows={6}
        maxLength={MAX_INSTRUCTIONS}
        placeholder='e.g. "Answer in two sentences. Use simple English."'
        value={instrDraft}
        onChange={(e) => setInstrDraft(e.target.value)}
      />
      <div className="bx-save-row">
        <button className="bx-btn primary" disabled={!dirty || saving} onClick={handleSaveBox}>
          {saving ? "Saving…" : "Save"}
        </button>
        {savedFlash && <span className="bx-saved"><Icon icon={Check} size={12} className="ico-inline" />Saved</span>}
      </div>
    </Part>
  );
  const notesCard = detail && (
    <Part
      title={acent ? `Notes, ${detail.notes.length} of ${MAX_NOTES}` : "Notes"}
      action="Add or edit"
      peek={detail.notes.length ? <ul className="ax-list">{detail.notes.slice(-4).map((n) => <li key={n.id}>{n.content}</li>)}</ul> : <p>Short facts the AI should know.</p>}
      sub={`${detail.notes.length} / ${MAX_NOTES} short facts the AI should know`}
      open={isOpen("notes")}
      onToggle={() => toggleCard("notes")}
    >
      <div className="bx-hint">No passwords, keys, or personal numbers.</div>

      {detail.notes.length === 0 && <div className="bx-muted">No notes yet.</div>}

      {detail.notes.map((n) => (
        <div key={n.id} className="bx-note">
          {editingNoteId === n.id ? (
            <>
              <textarea
                className="bx-textarea"
                rows={3}
                maxLength={MAX_NOTE}
                value={editingText}
                onChange={(e) => setEditingText(e.target.value)}
              />
              <div className="bx-save-row">
                <button className="bx-btn primary small" disabled={noteBusy} onClick={() => handleSaveNote(n.id)}>
                  Save
                </button>
                <button className="bx-btn ghost small" onClick={() => setEditingNoteId(null)}>
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="bx-note-text">{n.content}</div>
              <div className="bx-note-actions">
                {n.source === "ai" && <span className="bx-badge">AI</span>}
                <span
                  className="bx-link"
                  {...press(() => { setEditingNoteId(n.id); setEditingText(n.content); })}
                >
                  Edit
                </span>
                <span className="bx-link danger" {...press(() => handleDeleteNote(n.id))}>
                  Delete
                </span>
              </div>
            </>
          )}
        </div>
      ))}

      <textarea
        className="bx-textarea"
        rows={3}
        maxLength={MAX_NOTE}
        placeholder="Add a note…"
        value={noteDraft}
        onChange={(e) => setNoteDraft(e.target.value)}
      />
      <div className="bx-save-row">
        <button
          className="bx-btn primary"
          disabled={!noteDraft.trim() || noteBusy || detail.notes.length >= MAX_NOTES}
          onClick={handleAddNote}
        >
          {noteBusy ? "…" : "+ Add note"}
        </button>
        <span className="bx-counter-inline">{noteDraft.length} / {MAX_NOTE}</span>
      </div>
    </Part>
  );
  const githubCard = detail && repo && (repo.ready || repo.connected) && (
    <Part
      title="GitHub"
      action={repo.connected ? "Show" : "Connect"}
      peek={<p>{repo.connected ? `${repo.connected.full_name}, ${repo.connected.branch}` : "Connect a repository. You approve what the AI sees."}</p>}
      sub={repo.connected ? `${repo.connected.full_name} · ${repo.connected.branch}` : "Connect a repository. You approve what the AI sees"}
      open={isOpen("github")}
      onToggle={() => toggleCard("github")}
    >
      <BoxRepo
        key={detail.box.id}
        boxId={detail.box.id}
        repo={repo}
        onRepo={setRepo}
        back={githubBack?.boxId === detail.box.id ? githubBack : null}
        onBackDone={onGithubBackDone}
        onError={setError}
        onChanged={() => { setRepoVersion((v) => v + 1); setFilesVersion((v) => v + 1); }}
      />
    </Part>
  );
  const filesCard = detail && (
    <Part
      title={acent ? "Files, by size" : "Files"}
      sub="Text, code and PDFs the AI can search"
      open={isOpen("files")}
      onToggle={() => toggleCard("files")}
    >
      <BoxFiles boxId={detail.box.id} version={repoVersion} onError={setError} onOpenFile={onOpenFile} onChanged={() => setFilesVersion((v) => v + 1)} onAiOff={() => setAccessVersion((v) => v + 1)} />
    </Part>
  );
  const linesCard = detail && (
    <Part
      title="Lines"
      sub={
        waiting > 0
          ? `${waiting} group proposal${waiting === 1 ? "" : "s"} waiting for your approval`
          : "Connect files, and group them by name or by hand"
      }
      open={isOpen("lines")}
      onToggle={() => toggleCard("lines")}
    >
      {linesForm}
    </Part>
  );
  const deleteRow = (
    <div className="bx-danger-zone">
      <button className="bx-btn danger" onClick={handleDeleteBox}>Delete this workforce</button>
    </div>
  );

  return (
    <section className="wf-page" aria-label="Workforce">
      {!sheet && <div className="bx-header">
        {openBoxId && (
          <button type="button" className="btn-bare bx-icon-btn" onClick={backToList} title="All workforces">
            <Icon icon={ArrowLeft} size={14} />
          </button>
        )}
        <div className="bx-title">{openBoxId ? detail?.box.title || "Workforce" : "Workforces"}</div>
        <button
          className="bx-btn ghost small"
          onClick={openTo ? onBackToChat : onClose}
          title={openTo ? "Return to the chat you were in" : "Close and return to a new chat"}
        >
          <Icon icon={openTo ? ArrowLeft : X} size={13} className="ico-inline" />{openTo ? "Back to chat" : "Close"}
        </button>
      </div>}

      {error && <div className="bx-error">{error}</div>}

      <div className="bx-body">
        <div className={`wf-inner ${openBoxId ? "wide" : ""} ${acent && !openBoxId ? "ax-list-page" : ""}`}>
          <NeoGlobe />
          {!openBoxId && (
            <>
              {sheet && (
                <div className="kx-head">
                  <h1>{kashir ? "Your workforces" : "Workforces"}</h1>
                  {!acent && <span className="kx-soft">{boxes.length}{plan ? ` of ${plan.caps.boxes}` : ""}</span>}
                  {acent && createRow}
                </div>
              )}
              <div className="bx-intro">
                A workforce is a project space: standing instructions, short notes, files and lines. Start a chat
                with one and the AI uses it. Incognito chats never use a workforce.
              </div>

              {!sheet && createRow}
              {!sheet && <div className="bx-counter">
                {boxes.length}{plan ? ` / ${plan.caps.boxes}` : ""} workforces
                {plan && PLAN_NAMES[plan.plan] ? ` · ${PLAN_NAMES[plan.plan]}` : ""}
              </div>}

              {loading && <div className="bx-muted">Loading workforces…</div>}
              {!loading && boxes.length === 0 && (
                <div className="bx-muted">No workforces yet. Create one {sheet && !acent ? "below" : "above"}.</div>
              )}

              {boxes.map((b) => (
                <div key={b.id} className="bx-row" {...press(() => openBox(b.id))}>
                  {sheet ? mark(b.id) : <span className="bx-row-icon"><Icon icon={Package} size={16} /></span>}
                  <div className="bx-row-text">
                    <div className="bx-row-title">{b.title}</div>
                    <div className="bx-row-meta">
                      {b.has_instructions ? "Instructions set" : "No instructions"} · {b.note_count} note
                      {b.note_count === 1 ? "" : "s"}{acent && b.updated_at ? ` · changed ${timeAgo(b.updated_at)}` : ""}
                    </div>
                  </div>
                  {activeBoxId === b.id && <span className="bx-badge">In use</span>}
                  {acent && <Units total={MAX_NOTES} on={b.note_count} per={25} label={`${b.note_count} of ${MAX_NOTES} notes`} />}
                </div>
              ))}
              {sheet && !acent && createRow}
              {acent && plan && !loading && <RoomTile plan={plan} count={boxes.length} />}
            </>
          )}

          {openBoxId && detailLoading && <div className="bx-muted">Loading workforce…</div>}

          {openBoxId && detail && (
            <div className="wf-grid">
              {/* ---------- Left: chat input + recent chats ---------- */}
              <div className="wf-left">
                {sheet && (
                  <div className="kx-head">
                    {(neo || acent) && <button type="button" className="btn-bare bx-icon-btn" onClick={backToList} title="All workforces"><Icon icon={ArrowLeft} size={18} /></button>}
                    {mark(detail.box.id)}
                    <div className="kx-head-text">
                      <h1>{detail.box.title}</h1>
                      <div className="kx-soft">{acent ? [`${detail.notes.length} note${detail.notes.length === 1 ? "" : "s"}`, `${recent.length}${recent.length === 8 ? " newest" : ""} chat${recent.length === 1 ? "" : "s"}`].join(", ") : instrPreview}</div>
                    </div>
                    {kashir && <button type="button" className="bx-btn ghost" onClick={backToList}>All workforces</button>}
                  </div>
                )}
                <div className="wf-composer">
                  <textarea
                    className="wf-composer-input"
                    rows={3}
                    maxLength={MAX_MESSAGE}
                    placeholder={sheet ? `Ask ${detail.box.title} something` : "Ask in this workforce…"}
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleStartChat();
                      }
                    }}
                  />
                  <div className="wf-composer-bar">
                    <span className="wf-composer-hint">Starts a new chat that uses this workforce</span>
                    <button type="button"
                      className="btn-bare send-btn"
                      style={{ opacity: chatDraft.trim() ? 1 : 0.4 }}
                      onClick={handleStartChat}
                      title="Start chat"
                    >
                      <Icon icon={ArrowUp} stroke={2} />
                    </button>
                  </div>
                </div>

                {!neo && !acent && <div className="bx-section-label">Recent chats in this workforce</div>}
                {!neo && !acent && recentChats}
                {neo && (
                  <div className="nx-parts" role="group" aria-label="Parts of this workforce">
                    {[
                      ["files", "Files"],
                      ["notes", `Notes, ${detail.notes.length}`],
                      ["lines", waiting > 0 ? `Lines, ${waiting} waiting` : "Lines"],
                      ["chats", `Chats, ${recent.length}`],
                      ...(repo && (repo.ready || repo.connected) ? [["github", "GitHub"]] : []),
                      ["instructions", "Instructions"],
                    ].map(([id, word]) => (
                      <button key={id} type="button" className={`btn-bare nx-part ${tab === id ? "on" : ""}`} aria-pressed={tab === id} onClick={() => setTab(id)}>{word}</button>
                    ))}
                  </div>
                )}
              </div>

              {/* ---------- Right: project cards ---------- */}
              <div className="wf-right">
                {neo && tab === "chats" && <div className="wf-card open"><div className="wf-card-body">{recentChats}</div></div>}
                {!acent && <>{instructionsCard}{notesCard}{githubCard}{filesCard}{linesCard}</>}
                {(kashir || !sheet || tab === "instructions") && !acent && deleteRow}
                {acent && (
                  <>
                    <div className="ax-stack">{filesCard}{instructionsCard}{notesCard}{deleteRow}</div>
                    <div className="ax-stack">
                      <AccessTiles
                        boxId={detail.box.id}
                        version={`${filesVersion}-${accessVersion}-${isOpen("lines")}`}
                        waiting={waiting}
                        open={isOpen("lines")}
                        onToggle={() => toggleCard("lines")}
                        onOpenMap={() => setGraphOpen(true)}
                      >
                        {linesForm}
                      </AccessTiles>
                      {githubCard}
                      <section className="ax-tile"><div className="ax-head"><h2>Newest chats</h2></div>{recentChats}</section>
                    </div>
                  </>
                )}
              </div>
              {neo && sideHost && (
                <NeoAccess host={sideHost} boxId={detail.box.id} version={`${filesVersion}-${accessVersion}`} notes={detail.notes.length} maxNotes={MAX_NOTES} onOpenMap={() => setGraphOpen(true)} />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}