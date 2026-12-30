import { useState, useEffect, useRef } from "react";
import { useLook } from "../useLook";
import { Paperclip, Presentation, Table, Search, ArrowUp, Plus, X, Check, Square, Image as ImageIcon, SquareCode, GitPullRequest, FileText, FileCode2, Film, Upload } from "lucide-react";
import ModelPicker from "./ModelPicker";
import ImagePanel from "./ImagePanel";
import Icon from "./Icon";
import { useIsMobile } from "../useIsMobile";
import { MAX_PICTURES } from "../pictureEncode";
import { kindLabel } from "../uploadRoute";
import { clock } from "../videoStills";

// Bottom input zone. Desktop: the text on top, under it the tools with their names, the Create menu, the model and Send.
// Phone: the model above, then one "+" Tools button that opens a vertical menu.
// UP-3: ONE Upload button (it replaces the paperclip and the UP-2b Picture button). It takes any file: documents,
// PDFs, code, Word, PowerPoint, Excel, pictures and a video. App sorts them (uploadRoute.js). You can also drop files
// on the input or paste a picture. Everything attached to the next message shows in one tray above the input.
// Pictures and video stills are never used in incognito, and wait in this browser (not uploaded) while the chosen
// model can't read pictures, with a one-tap switch to Qwen4 35B.

function kb(n) {
  return n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function Remove({ onClick, what }) {
  return (
    <button type="button" className="pic-remove" title={`Remove this ${what}`} aria-label={`Remove ${what}`} onClick={onClick}>
      <Icon icon={X} size={13} />
    </button>
  );
}

// Canvas C3: says that this message goes to the canvas AI, and to which canvas. Without it, it is a normal message.
function CanvasTarget({ target, use, onRemove }) {
  return (
    <div className="cv-target-row">
      <span className="cv-target">
        <Icon icon={SquareCode} size={13} />
        <span>{target.kind === "new" ? (target.lang === "python" ? "New canvas: Python" : "New canvas") : `Canvas: ${target.title}`}</span>
        <button type="button" aria-label="Send as a normal message instead" title="Send as a normal message instead" onClick={onRemove}>
          <Icon icon={X} size={13} />
        </button>
      </span>
      {use && <span className="cv-use">{use.used} of {use.max} canvas requests today</span>}
    </div>
  );
}

function UploadTray({ pictures, video, doc, preparing, uploadingDoc, onRemovePicture, onRemoveVideo, onClearDoc, modelSees, modelLabel, visionModel, onUseVisionModel, forCanvas }) {
  const hasVisual = pictures.length > 0 || !!video;
  if (!hasVisual && !doc && !preparing && !uploadingDoc) return null;
  const switcher = visionModel && (
    <button type="button" className="pic-switch" onClick={onUseVisionModel}>Use {visionModel.label}</button>
  );
  const docIcon = doc && (doc.kind === "code" ? FileCode2 : FileText);
  return (
    <div className="pic-tray up-tray">
      {pictures.map((p) => (
        <div key={p.key} className={`pic-chip ${p.id ? "" : "waiting"}`}>
          <img className="pic-thumb" src={p.url} alt="" />
          <div className="pic-info">
            <div className="pic-name" title={p.name}>{p.name || "Picture"}</div>
            <div className="pic-meta">{p.width}×{p.height} · {kb(p.bytes || 0)}</div>
          </div>
          <Remove what="picture" onClick={() => onRemovePicture(p.key)} />
        </div>
      ))}
      {video && (
        <div className={`pic-chip vid-chip ${video.stills.every((x) => x.id) ? "" : "waiting"}`}>
          <div className="vid-strip" aria-hidden="true">
            {video.stills.slice(0, 4).map((x) => (
              <img key={x.key} className="vid-thumb" src={x.url} alt="" />
            ))}
          </div>
          <div className="pic-info">
            <div className="pic-name" title={video.name}>
              <Icon icon={Film} size={12} className="ico-inline" /> {video.name || "Video"}
            </div>
            <div className="pic-meta">{clock(video.seconds)} · {video.stills.length} stills · no sound</div>
          </div>
          <Remove what="video" onClick={onRemoveVideo} />
        </div>
      )}
      {doc && (
        <div className="pic-chip doc-chip">
          <div className="doc-chip-icon"><Icon icon={docIcon} size={18} /></div>
          <div className="pic-info">
            <div className="pic-name" title={doc.fileName}>{doc.fileName}</div>
            <div className="pic-meta">
              {doc.kind ? `${kindLabel(doc.kind)} · ` : ""}{doc.text.length.toLocaleString()} characters{doc.truncated ? " · cut to fit" : ""}
            </div>
          </div>
          <Remove what="document" onClick={onClearDoc} />
        </div>
      )}
      {preparing && <div className="pic-chip pic-busy">Preparing…</div>}
      {uploadingDoc && <div className="pic-chip pic-busy">Reading the document…</div>}
      {forCanvas && (hasVisual || doc) && (
        <div className="pic-note warn">This message goes to the canvas, and files are not sent with it. Press ✕ on the canvas label to ask about the file.</div>
      )}
      {!forCanvas && hasVisual && (
        <div className={`pic-note ${modelSees ? "" : "warn"}`}>
          {modelSees ? (
            <>
              {video ? "The video stays on your device: only its stills" : "Pictures"} go only to {modelLabel}, through hosts that keep nothing. Never stored by us. Don't upload ID cards, bank cards or passwords.
            </>
          ) : (
            <>{modelLabel} can't read pictures or videos, so {video ? "the video's stills wait" : "they wait"} here, not uploaded. {switcher}</>
          )}
        </div>
      )}
      {!forCanvas && doc && !hasVisual && (
        <div className="pic-note">Your next questions go to the AI together with this document.</div>
      )}
      {!forCanvas && doc && hasVisual && (
        <div className="pic-note">A message with a {video ? "video" : "picture"} doesn't use the document. Ask about the document in a message of its own.</div>
      )}
    </div>
  );
}

// NeoXA: what "/" lists. `saves` = not offered in an incognito chat.
const SLASH = [
  { id: "search", icon: Search, does: "Search the web" },
  { id: "upload", icon: Paperclip, does: "Upload a file" },
  { id: "canvas", icon: SquareCode, does: "Build a web page or a Python script", saves: true },
  { id: "change", icon: GitPullRequest, does: "Change files of the repository", repo: true },
  { id: "image", icon: ImageIcon, does: "Create an image", saves: true },
  { id: "sheet", icon: Table, does: "Make a spreadsheet (Excel)", makes: "xlsx" },
  { id: "slides", icon: Presentation, does: "Make a presentation (PowerPoint)", makes: "pptx" },
];

export default function ChatInput({
  input, onInputChange, onKeyDown, onSend, onGenerate, onToggleSearch, searchMode,
  loading, generating, searching, uploading, onUploadFiles,
  activeDoc, onClearDoc, models, frontierInfo, selectedModel, onSelectModel,
  isIncognito, imageOpen, onToggleImage, onImageStarted, imageBusy,
  selectedThinking, onSelectThinking, showThinking, onShowThinking, canStop, onStop,
  pictures = [], pictureBusy = false, preparing = false, onRemovePicture, video = null, onRemoveVideo,
  modelSees = false, visionModel = null, onUseVisionModel,
  canvasTarget = null, canvasUse = null, onDropCanvasTarget, onToggleNewCanvas,
  repoName = null, changeMode = false, onToggleChange, // Exodus step 3b: the connected repository, and "Change files"
  number, // AcentXE: the number your next question gets
}) {
  const isMobile = useIsMobile();
  const look = useLook();
  const kashir = look === "kashirax";
  const neo = look === "neoxa";
  const oneRow = isMobile || kashir; // [Add] [text] [send], with every tool under Add
  const [toolsOpen, setToolsOpen] = useState(false);
  const [making, setMaking] = useState(null); // NeoXA, after /sheet or /slides: "xlsx" | "pptx", what the next message becomes
  const [slashAt, setSlashAt] = useState(0);
  const [slashOff, setSlashOff] = useState(false); // Escape closed the list
  const [dropping, setDropping] = useState(false);
  const dragDepth = useRef(0);
  const toolsRef = useRef(null);
  const uploadInputRef = useRef(null);
  const modelLabel = (models || []).find((m) => m.id === selectedModel)?.label || "This model";
  const attachedCount = pictures.length + (video ? 1 : 0) + (activeDoc ? 1 : 0);
  const busyUpload = uploading || pictureBusy;

  function pickFiles() {
    uploadInputRef.current?.click();
  }

  function takeFiles(list) {
    const files = Array.from(list || []);
    if (files.length && onUploadFiles) onUploadFiles(files);
  }

  // One hidden input for everything. No `accept`, so the system picker shows every file.
  const uploadInput = (
    <input
      ref={uploadInputRef}
      type="file"
      multiple
      style={{ display: "none" }}
      onChange={(e) => {
        takeFiles(e.target.files);
        e.target.value = "";
      }}
    />
  );

  // UP-3: drop files anywhere on the input zone.
  const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes("Files");
  const dropHandlers = {
    onDragEnter: (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current += 1;
      setDropping(true);
    },
    onDragOver: (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    },
    onDragLeave: (e) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(dragDepth.current - 1, 0);
      if (!dragDepth.current) setDropping(false);
    },
    onDrop: (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDropping(false);
      takeFiles(e.dataTransfer.files);
    },
  };

  // UP-3: paste a picture (or a copied file) into the message box. Pasted text works as always.
  function onPaste(e) {
    const files = Array.from(e.clipboardData?.files || []);
    if (!files.length) return;
    e.preventDefault();
    takeFiles(files);
  }

  useEffect(() => {
    if (!toolsOpen) return;
    function onOutside(e) {
      if (toolsRef.current && !toolsRef.current.contains(e.target)) setToolsOpen(false);
    }
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [toolsOpen]);

  const canGenerate = !!input.trim() && !generating;
  // NeoXA: "/" at the start of a message lists the tools. Nothing is sent until a normal message is.
  const typed = neo && !slashOff && /^\/([a-z]*)$/i.exec(input);
  const slash = typed ? SLASH.filter((c) => c.id.startsWith(typed[1].toLowerCase()) && !(c.saves && isIncognito) && !(c.repo && !repoName)) : [];
  const slashOn = slash[Math.min(slashAt, slash.length - 1)];
  const makeNow = neo && making;
  function pickSlash(c) {
    onInputChange("");
    setSlashAt(0);
    setMaking(c.makes || null);
    if (c.id === "search" && !searchMode) onToggleSearch();
    if (c.id === "upload") pickFiles();
    if (c.id === "canvas" && canvasTarget?.kind !== "new") onToggleNewCanvas();
    if (c.id === "change" && !changeMode) onToggleChange();
    if (c.id === "image" && !imageOpen) onToggleImage?.();
  }
  function send() {
    if (!makeNow) return onSend();
    if (!input.trim() || generating) return;
    setMaking(null);
    onGenerate(makeNow);
  }
  function onKey(e) {
    if (slash.length) {
      const go = { ArrowDown: 1, ArrowUp: slash.length - 1 }[e.key];
      if (go) {
        e.preventDefault();
        return setSlashAt((Math.min(slashAt, slash.length - 1) + go) % slash.length);
      }
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
        e.preventDefault();
        return pickSlash(slashOn);
      }
      if (e.key === "Escape") return setSlashOff(true);
    }
    if (makeNow && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      return send();
    }
    onKeyDown(e);
  }

  const placeholder = makeNow && !generating
    ? makeNow === "xlsx" ? "What should the spreadsheet be about?" : "What should the presentation be about?"
    : searching
    ? "Searching the web…"
    : searchMode
    ? "Search the web…"
    : generating
    ? "Planning your document…"
    : changeMode
    ? "What should change, and in which file?"
    : canvasTarget
    ? canvasTarget.kind === "new" ? canvasTarget.lang === "python" ? "Describe the script to build…" : "Describe the page to build…" : "Ask for a change…"
    : activeDoc && !pictures.length && !video
    ? `Ask about ${activeDoc.fileName}…`
    : neo ? "Ask, or type / for a tool" : look === "acentxe" ? number > 1 ? "Your next question" : "Your question" : "Message IsahiriAI…";

  const textarea = (
    <textarea
      className="chat-input"
      placeholder={placeholder}
      rows={1}
      value={input}
      onChange={(e) => { setSlashOff(false); onInputChange(e.target.value); }}
      onKeyDown={onKey}
      onPaste={onPaste}
      disabled={loading || generating || searching}
    />
  );

  // UP-1a: while a chat reply is on its way (or still typing out), the send arrow becomes Stop.
  const sendBtn = canStop ? (
    <button type="button" className="btn-bare send-btn stop-btn" title="Stop waiting for this answer (it still counts as a message)" aria-label="Stop" key="stop" onClick={onStop}>
      <Icon icon={Square} size={13} stroke={2.5} fill="currentColor" />
    </button>
  ) : (
    <button type="button" className="btn-bare send-btn" style={{ opacity: !input.trim() || loading ? 0.4 : 1 }} key="send" aria-label="Send" onClick={send}>
      <Icon icon={ArrowUp} stroke={2} />
    </button>
  );

  const targetRow = makeNow ? (
    <div className="cv-target-row">
      <span className="cv-target">
        <Icon icon={makeNow === "xlsx" ? Table : Presentation} size={13} />
        <span>{makeNow === "xlsx" ? "New spreadsheet" : "New presentation"}</span>
        <button type="button" aria-label="Send as a normal message instead" title="Send as a normal message instead" onClick={() => setMaking(null)}><Icon icon={X} size={13} /></button>
      </span>
    </div>
  ) : changeMode ? (
    <div className="cv-target-row">
      <span className="cv-target">
        <Icon icon={GitPullRequest} size={13} />
        <span>Change files: {repoName}</span>
        <button type="button" aria-label="Send as a normal message instead" title="Send as a normal message instead" onClick={onToggleChange}><Icon icon={X} size={13} /></button>
      </span>
    </div>
  ) : canvasTarget && <CanvasTarget target={canvasTarget} use={canvasUse} onRemove={onDropCanvasTarget} />;
  const newCanvas = canvasTarget?.kind === "new";
  const picker = (
    <ModelPicker
      models={models}
      frontierInfo={frontierInfo}
      value={selectedModel}
      onChange={onSelectModel}
      disabled={loading || generating || searching}
      thinking={selectedThinking}
      onThinking={onSelectThinking}
      shows={showThinking}
      onShows={onShowThinking}
    />
  );
  // Presentation and spreadsheet are made from the typed text, so they say so while there is none.
  const makeItem = (type, icon, label) => (
    <button type="button" className={`btn-bare tools-item ${canGenerate ? "" : "dim"}`} disabled={!canGenerate} onClick={() => { setToolsOpen(false); onGenerate(type); }}>
      <Icon icon={icon} size={16} />
      <span>{label}{!canGenerate && <small>{generating ? "One is being made now" : "Type what it should be about first"}</small>}</span>
    </button>
  );
  const imageItem = !isIncognito && (
    <button type="button" className={`btn-bare tools-item ${imageOpen ? "on" : ""}`} onClick={() => { setToolsOpen(false); if (onToggleImage) onToggleImage(); }}>
      <Icon icon={ImageIcon} size={16} />Create an image
      {imageOpen && <Icon icon={Check} size={14} className="tools-check" />}
    </button>
  );

  return (
    <div className={`input-zone ${dropping ? "drop-on" : ""}`} {...dropHandlers}>
      {dropping && (
        <div className="drop-hint" aria-hidden="true">
          <Icon icon={Upload} size={18} /> Drop files to upload: documents, code, pictures or a video
        </div>
      )}
      <ImagePanel
        open={!!imageOpen && !isIncognito}
        onClose={onToggleImage}
        onStarted={onImageStarted}
        busy={!!imageBusy}
      />

      <UploadTray
        pictures={isIncognito ? [] : pictures}
        video={isIncognito ? null : video}
        doc={activeDoc}
        preparing={preparing}
        uploadingDoc={uploading}
        onRemovePicture={onRemovePicture}
        onRemoveVideo={onRemoveVideo}
        onClearDoc={onClearDoc}
        modelSees={modelSees}
        modelLabel={selectedModel === "auto" || !selectedModel ? (visionModel ? visionModel.label : "a model that reads pictures") : modelLabel}
        visionModel={visionModel}
        onUseVisionModel={onUseVisionModel}
        forCanvas={!!canvasTarget}
      />

      {isMobile && picker}

      {slash.length > 0 && (
        <div className="slash-menu" role="listbox" aria-label="Tools">
          {slash.map((c) => (
            <div key={c.id} role="option" aria-selected={c === slashOn} className="slash-item" onMouseDown={(e) => e.preventDefault()} onClick={() => pickSlash(c)}>
              <Icon icon={c.icon} size={16} /><b>/{c.id}</b><span>{c.does}</span>
            </div>
          ))}
        </div>
      )}

      {uploadInput}
      {oneRow ? (
        <div data-number={number} className={`input-shell ${targetRow ? "has-target" : ""}`}>
          {targetRow}
          <div className="tools-wrap" ref={toolsRef}>
            <button type="button"
              className={`btn-bare attach-btn ${toolsOpen || searchMode ? "active-mode" : ""}`}
              title="Tools"
              onClick={() => setToolsOpen((o) => !o)}
            >
              {busyUpload ? "…" : <Icon icon={toolsOpen ? X : Plus} />}
              {!isMobile && <span>Add</span>}
            </button>
            {toolsOpen && (
              <div className="tools-menu">
                <button type="button"
                  className="btn-bare tools-item"
                  onClick={() => { setToolsOpen(false); pickFiles(); }}
                >
                  <Icon icon={Paperclip} size={16} />Upload a file
                  {attachedCount > 0 && <span className="tools-count">{attachedCount} attached</span>}
                </button>
                {makeItem("pptx", Presentation, "Create a presentation")}
                {makeItem("xlsx", Table, "Create a spreadsheet")}
                <button type="button"
                  className={`btn-bare tools-item ${searchMode ? "on" : ""}`}
                  onClick={() => { setToolsOpen(false); onToggleSearch(); }}
                >
                  <Icon icon={Search} size={16} />Search the web
                  {searchMode && <Icon icon={Check} size={14} className="tools-check" />}
                </button>
                {!isIncognito && (
                  <button type="button"
                    className={`btn-bare tools-item ${newCanvas ? "on" : ""}`}
                    onClick={() => { setToolsOpen(false); onToggleNewCanvas(); }}
                  >
                    <Icon icon={SquareCode} size={16} />New canvas (a web page or Python)
                    {newCanvas && <Icon icon={Check} size={14} className="tools-check" />}
                  </button>
                )}
                {repoName && (
                  <button type="button" className={`btn-bare tools-item ${changeMode ? "on" : ""}`} onClick={() => { setToolsOpen(false); onToggleChange(); }}>
                    <Icon icon={GitPullRequest} size={16} />Change files of the repository
                    {changeMode && <Icon icon={Check} size={14} className="tools-check" />}
                  </button>
                )}
                {imageItem}
                <div className="tools-hint">Upload takes documents, PDFs, code, Word, PowerPoint, Excel, up to {MAX_PICTURES} pictures or 1 video.</div>
              </div>
            )}
          </div>
          {textarea}
          {!isMobile && picker}
          {sendBtn}
        </div>
      ) : (
        <div data-number={number} className={`input-shell wide ${targetRow ? "has-target" : ""}`}>
          {targetRow}
          {textarea}
          <div className="tool-row">
            <button type="button"
              className={`btn-bare tool-btn ${attachedCount ? "on" : ""}`}
              title="Upload documents, PDFs, code, Word, PowerPoint, Excel, pictures or a video. You can also drop files here or paste a picture."
              onClick={pickFiles}
            >
              <Icon icon={Paperclip} size={16} /><span>{busyUpload ? "Reading…" : "Upload"}</span>
            </button>
            <button type="button"
              className={`btn-bare tool-btn ${searchMode ? "on" : ""}`}
              aria-pressed={searchMode}
              title={searchMode ? "Your next message searches the web. Press to turn off" : "Search the web for current information"}
              onClick={onToggleSearch}
            >
              <Icon icon={Search} size={16} /><span>Search web</span>
            </button>
            {!isIncognito && (
              <button type="button"
                className={`btn-bare tool-btn ${newCanvas ? "on" : ""}`}
                aria-pressed={newCanvas}
                title={newCanvas ? "Your next message starts a new canvas. Press to turn off" : "The AI builds a web page or a Python script from your message"}
                onClick={onToggleNewCanvas}
              >
                <Icon icon={SquareCode} size={16} /><span>Canvas</span>
              </button>
            )}
            {repoName && (
              <button type="button"
                className={`btn-bare tool-btn ${changeMode ? "on" : ""}`}
                aria-pressed={changeMode}
                title={changeMode ? "Your next message asks for a change. Press to turn off" : `The AI changes files of ${repoName}. You approve every line before it is sent`}
                onClick={onToggleChange}
              >
                <Icon icon={GitPullRequest} size={16} /><span>Change files</span>
              </button>
            )}
            <div className="tools-wrap" ref={toolsRef}>
              <button type="button"
                className={`btn-bare tool-btn ${toolsOpen || imageOpen ? "on" : ""}`}
                aria-expanded={toolsOpen}
                title="Create a presentation, a spreadsheet or an image"
                onClick={() => setToolsOpen((o) => !o)}
              >
                <Icon icon={toolsOpen ? X : Plus} size={16} /><span>Create</span>
              </button>
              {toolsOpen && (
                <div className="tools-menu">
                  {makeItem("pptx", Presentation, "Presentation (PowerPoint)")}
                  {makeItem("xlsx", Table, "Spreadsheet (Excel)")}
                  {imageItem}
                </div>
              )}
            </div>
            <span className="tool-gap" />
            {picker}
            {sendBtn}
          </div>
        </div>
      )}
    </div>
  );
}
