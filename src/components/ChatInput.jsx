import { useState, useEffect, useRef } from "react";
import { Paperclip, Presentation, Table, Search, ArrowUp, Plus, X, Check, Square, Image as ImageIcon, SquareCode, FileText, FileCode2, Film, Upload } from "lucide-react";
import ModelPicker from "./ModelPicker";
import ImagePanel from "./ImagePanel";
import Icon from "./Icon";
import { useIsMobile } from "../useIsMobile";
import { MAX_PICTURES } from "../pictureEncode";
import { kindLabel } from "../uploadRoute";
import { clock } from "../videoStills";

// Bottom input zone. Desktop: upload / generate / search buttons in the bar.
// Phone: one "+" Tools button that opens a vertical menu.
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

export default function ChatInput({
  input, onInputChange, onKeyDown, onSend, onGenerate, onToggleSearch, searchMode,
  loading, generating, searching, uploading, onUploadFiles,
  activeDoc, onClearDoc, models, frontierInfo, selectedModel, onSelectModel,
  isIncognito, imageOpen, onToggleImage, onImageStarted, imageBusy,
  selectedThinking, onSelectThinking, canStop, onStop,
  pictures = [], pictureBusy = false, preparing = false, onRemovePicture, video = null, onRemoveVideo,
  modelSees = false, visionModel = null, onUseVisionModel,
  canvasTarget = null, canvasUse = null, onDropCanvasTarget, onToggleNewCanvas,
}) {
  const isMobile = useIsMobile();
  const [toolsOpen, setToolsOpen] = useState(false);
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
  const placeholder = searching
    ? "Searching the web…"
    : searchMode
    ? "Search the web…"
    : generating
    ? "Planning your document…"
    : canvasTarget
    ? canvasTarget.kind === "new" ? canvasTarget.lang === "python" ? "Describe the script to build…" : "Describe the page to build…" : "Ask for a change…"
    : activeDoc && !pictures.length && !video
    ? `Ask about ${activeDoc.fileName}…`
    : "Message IsahiriAI…";

  const textarea = (
    <textarea
      className="chat-input"
      placeholder={placeholder}
      rows={1}
      value={input}
      onChange={(e) => onInputChange(e.target.value)}
      onKeyDown={onKeyDown}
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
    <button type="button" className="btn-bare send-btn" style={{ opacity: !input.trim() || loading ? 0.4 : 1 }} key="send" aria-label="Send" onClick={onSend}>
      <Icon icon={ArrowUp} stroke={2} />
    </button>
  );

  const targetRow = canvasTarget && <CanvasTarget target={canvasTarget} use={canvasUse} onRemove={onDropCanvasTarget} />;
  const newCanvas = canvasTarget?.kind === "new";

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

      {!isMobile && (
        <ModelPicker
          models={models}
          frontierInfo={frontierInfo}
          value={selectedModel}
          onChange={onSelectModel}
          disabled={loading || generating || searching}
          thinking={selectedThinking}
          onThinking={onSelectThinking}
        />
      )}

      {uploadInput}
      {isMobile ? (
        <div className={`input-shell ${targetRow ? "has-target" : ""}`}>
          {targetRow}
          <div className="tools-wrap" ref={toolsRef}>
            <button type="button"
              className={`btn-bare attach-btn ${toolsOpen || searchMode ? "active-mode" : ""}`}
              title="Tools"
              onClick={() => setToolsOpen((o) => !o)}
            >
              {busyUpload ? "…" : <Icon icon={toolsOpen ? X : Plus} />}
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
                <button type="button"
                  className={`btn-bare tools-item ${canGenerate ? "" : "dim"}`}
                  onClick={() => { setToolsOpen(false); onGenerate("pptx"); }}
                >
                  <Icon icon={Presentation} size={16} />Create a presentation
                </button>
                <button type="button"
                  className={`btn-bare tools-item ${canGenerate ? "" : "dim"}`}
                  onClick={() => { setToolsOpen(false); onGenerate("xlsx"); }}
                >
                  <Icon icon={Table} size={16} />Create a spreadsheet
                </button>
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
                {!isIncognito && (
                  <button type="button"
                    className={`btn-bare tools-item ${imageOpen ? "on" : ""}`}
                    onClick={() => { setToolsOpen(false); if (onToggleImage) onToggleImage(); }}
                  >
                    <Icon icon={ImageIcon} size={16} />Create an image
                    {imageOpen && <Icon icon={Check} size={14} className="tools-check" />}
                  </button>
                )}
                <div className="tools-hint">Upload takes documents, PDFs, code, Word, PowerPoint, Excel, up to {MAX_PICTURES} pictures or 1 video. Presentation and spreadsheet use the text you typed.</div>
              </div>
            )}
          </div>
          {textarea}
          {sendBtn}
        </div>
      ) : (
        <div className={`input-shell ${targetRow ? "has-target" : ""}`}>
          {targetRow}
          <button type="button"
            className={`btn-bare attach-btn ${attachedCount ? "active-mode" : ""}`}
            title="Upload a file: documents, PDFs, code, Word, PowerPoint, Excel, pictures or a video. You can also drop files here or paste a picture."
           
            aria-label="Upload a file"
            onClick={pickFiles}
          >
            {busyUpload ? "…" : <Icon icon={Paperclip} />}
          </button>
          <button type="button"
            className="btn-bare attach-btn"
            title="Create a PowerPoint from your message"
            onClick={() => onGenerate("pptx")}
            style={{ opacity: !input.trim() || generating ? 0.4 : 1 }}
          >
            <Icon icon={Presentation} />
          </button>
          <button type="button"
            className="btn-bare attach-btn"
            title="Create an Excel spreadsheet from your message"
            onClick={() => onGenerate("xlsx")}
            style={{ opacity: !input.trim() || generating ? 0.4 : 1 }}
          >
            <Icon icon={Table} />
          </button>
          <button type="button"
            className={`btn-bare attach-btn ${searchMode ? "active-mode" : ""}`}
            title={searchMode ? "Web search mode ON — click to turn off" : "Search the web for current info"}
            onClick={onToggleSearch}
          >
            <Icon icon={Search} />
          </button>
          {!isIncognito && (
            <button type="button"
              className={`btn-bare attach-btn ${newCanvas ? "active-mode" : ""}`}
              title={newCanvas ? "New canvas ON — click to turn off" : "New canvas: the AI builds a web page or a Python script from your message"}
             
              aria-label="New canvas"
              onClick={onToggleNewCanvas}
            >
              <Icon icon={SquareCode} />
            </button>
          )}
          {!isIncognito && (
            <button type="button"
              className={`btn-bare attach-btn ${imageOpen ? "active-mode" : ""}`}
              title={imageOpen ? "Image mode ON — click to close" : "Create an image"}
              onClick={onToggleImage}
            >
              <Icon icon={ImageIcon} />
            </button>
          )}
          {textarea}
          {sendBtn}
        </div>
      )}
    </div>
  );
}
