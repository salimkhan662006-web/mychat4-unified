import { useState, useEffect, useRef } from "react";
import { Paperclip, Presentation, Table, Search, ArrowUp, Plus, X, Check, Square, Image as ImageIcon, ImagePlus } from "lucide-react";
import ModelPicker from "./ModelPicker";
import ImagePanel from "./ImagePanel";
import Icon from "./Icon";
import { useIsMobile } from "../useIsMobile";
import { ACCEPT as PICTURE_TYPES, MAX_PICTURES } from "../pictureEncode";

// Bottom input zone. Desktop: attach / generate / search buttons in the bar.
// Phone: one "+" Tools button that opens a vertical menu.
// UP-2b: a Picture button (desktop) / "Add a picture" row (phone) attaches up to 2 pictures for the AI to read.
// Hidden in incognito. Dimmed when the chosen model can't read pictures, with a one-tap switch to Qwen4 35B.

function kb(n) {
  return n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function PictureTray({ pictures, busy, onRemove, modelSees, modelLabel, visionModel, onUseVisionModel, reasonOpen }) {
  const switcher = visionModel && (
    <button type="button" className="pic-switch" onClick={onUseVisionModel}>Use {visionModel.label}</button>
  );
  if (!pictures.length && !busy && !reasonOpen) return null;
  return (
    <div className="pic-tray">
      {pictures.map((p) => (
        <div key={p.key} className="pic-chip">
          <img className="pic-thumb" src={p.url} alt="" />
          <div className="pic-info">
            <div className="pic-name" title={p.name}>{p.name || "Picture"}</div>
            <div className="pic-meta">{p.width}×{p.height} · {kb(p.bytes || 0)}</div>
          </div>
          <button type="button" className="pic-remove" title="Remove this picture" aria-label="Remove picture" onClick={() => onRemove(p.key)}>
            <Icon icon={X} size={13} />
          </button>
        </div>
      ))}
      {busy && <div className="pic-chip pic-busy">Preparing the picture…</div>}
      <div className={`pic-note ${modelSees ? "" : "warn"}`}>
        {modelSees ? (
          <>Sent only to {modelLabel}, through hosts that keep nothing. Never stored by us. Don't send pictures of ID cards, bank cards or passwords.</>
        ) : (
          <>{modelLabel} can't read pictures. {switcher}</>
        )}
      </div>
    </div>
  );
}

export default function ChatInput({
  input, onInputChange, onKeyDown, onSend, onGenerate, onToggleSearch, searchMode,
  loading, generating, searching, uploading, fileInputRef, onFileChange,
  activeDoc, onClearDoc, models, frontierInfo, selectedModel, onSelectModel,
  isIncognito, imageOpen, onToggleImage, onImageStarted, imageBusy,
  selectedThinking, onSelectThinking, canStop, onStop,
  pictures = [], pictureBusy = false, onAddPictures, onRemovePicture, modelSees = false, visionModel = null, onUseVisionModel,
}) {
  const isMobile = useIsMobile();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [pictureReason, setPictureReason] = useState(false); // the "can't read pictures" line after a click on a dimmed button
  const toolsRef = useRef(null);
  const pictureInputRef = useRef(null);
  const modelLabel = (models || []).find((m) => m.id === selectedModel)?.label || "This model";
  const picturesFull = pictures.length >= MAX_PICTURES;

  function pickPicture() {
    if (isIncognito || pictureBusy) return;
    if (!modelSees) {
      setPictureReason(true);
      return;
    }
    if (picturesFull) return;
    pictureInputRef.current?.click();
  }

  const pictureInput = !isIncognito && (
    <input
      ref={pictureInputRef}
      type="file"
      accept={PICTURE_TYPES}
      multiple
      style={{ display: "none" }}
      onChange={(e) => {
        if (onAddPictures) onAddPictures(e.target.files);
        e.target.value = "";
      }}
    />
  );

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
    : "Message IsahiriAI…";

  const textarea = (
    <textarea
      className="chat-input"
      placeholder={placeholder}
      rows={1}
      value={input}
      onChange={(e) => onInputChange(e.target.value)}
      onKeyDown={onKeyDown}
      disabled={loading || generating || searching}
    />
  );

  // UP-1a: while a chat reply is on its way (or still typing out), the send arrow becomes Stop.
  const sendBtn = canStop ? (
    <div className="send-btn stop-btn" title="Stop waiting for this answer (it still counts as a message)" role="button" aria-label="Stop" onClick={onStop}>
      <Icon icon={Square} size={13} stroke={2.5} fill="currentColor" />
    </div>
  ) : (
    <div className="send-btn" style={{ opacity: !input.trim() || loading ? 0.4 : 1 }} onClick={onSend}>
      <Icon icon={ArrowUp} stroke={2} />
    </div>
  );

  return (
    <div className="input-zone">
      <ImagePanel
        open={!!imageOpen && !isIncognito}
        onClose={onToggleImage}
        onStarted={onImageStarted}
        busy={!!imageBusy}
      />

      {!isIncognito && (
        <PictureTray
          pictures={pictures}
          busy={pictureBusy}
          onRemove={onRemovePicture}
          modelSees={modelSees}
          modelLabel={modelLabel}
          visionModel={visionModel}
          onUseVisionModel={onUseVisionModel}
          reasonOpen={pictureReason && !modelSees}
        />
      )}

      {activeDoc && (
        <div className="attach-indicator">
          <span className="attach-indicator-icon"><Icon icon={Paperclip} size={14} /></span>
          <span className="attach-indicator-text">
            Attached: <strong>{activeDoc.fileName}</strong> — your next message can reference it
          </span>
          <span className="attach-indicator-clear" onClick={onClearDoc}>Remove</span>
        </div>
      )}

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

      {isMobile ? (
        <div className="input-shell">
          <div className="tools-wrap" ref={toolsRef}>
            <div
              className={`attach-btn ${toolsOpen || searchMode ? "active-mode" : ""}`}
              title="Tools"
              onClick={() => setToolsOpen((o) => !o)}
            >
              {uploading ? "…" : <Icon icon={toolsOpen ? X : Plus} />}
            </div>
            {toolsOpen && (
              <div className="tools-menu">
                <div
                  className="tools-item"
                  onClick={() => { setToolsOpen(false); fileInputRef.current?.click(); }}
                >
                  <Icon icon={Paperclip} size={16} />Attach a document
                </div>
                {!isIncognito && (
                  <div
                    className={`tools-item ${modelSees && !picturesFull ? "" : "dim"}`}
                    onClick={() => { setToolsOpen(false); pickPicture(); }}
                  >
                    <Icon icon={ImagePlus} size={16} />Add a picture
                    {pictures.length > 0 && <span className="tools-count">{pictures.length}/{MAX_PICTURES}</span>}
                  </div>
                )}
                <div
                  className={`tools-item ${canGenerate ? "" : "dim"}`}
                  onClick={() => { setToolsOpen(false); onGenerate("pptx"); }}
                >
                  <Icon icon={Presentation} size={16} />Create a presentation
                </div>
                <div
                  className={`tools-item ${canGenerate ? "" : "dim"}`}
                  onClick={() => { setToolsOpen(false); onGenerate("xlsx"); }}
                >
                  <Icon icon={Table} size={16} />Create a spreadsheet
                </div>
                <div
                  className={`tools-item ${searchMode ? "on" : ""}`}
                  onClick={() => { setToolsOpen(false); onToggleSearch(); }}
                >
                  <Icon icon={Search} size={16} />Search the web
                  {searchMode && <Icon icon={Check} size={14} className="tools-check" />}
                </div>
                {!isIncognito && (
                  <div
                    className={`tools-item ${imageOpen ? "on" : ""}`}
                    onClick={() => { setToolsOpen(false); if (onToggleImage) onToggleImage(); }}
                  >
                    <Icon icon={ImageIcon} size={16} />Create an image
                    {imageOpen && <Icon icon={Check} size={14} className="tools-check" />}
                  </div>
                )}
                <div className="tools-hint">Presentation and spreadsheet use the text you typed as the request.</div>
              </div>
            )}
          </div>
          <input ref={fileInputRef} type="file" onChange={onFileChange} style={{ display: "none" }} disabled={uploading} />
          {pictureInput}
          {textarea}
          {sendBtn}
        </div>
      ) : (
        <div className="input-shell">
          <label className="attach-btn" title="Attach a document">
            {uploading ? "…" : <Icon icon={Paperclip} />}
            <input ref={fileInputRef} type="file" onChange={onFileChange} style={{ display: "none" }} disabled={uploading} />
          </label>
          {!isIncognito && (
            <div
              className={`attach-btn ${pictures.length ? "active-mode" : ""} ${modelSees && !picturesFull ? "" : "dimmed"}`}
              title={
                !modelSees
                  ? `${modelLabel} can't read pictures`
                  : picturesFull
                  ? `Up to ${MAX_PICTURES} pictures per message`
                  : "Add a picture for the AI to read"
              }
              onClick={pickPicture}
            >
              {pictureBusy ? "…" : <Icon icon={ImagePlus} />}
            </div>
          )}
          {pictureInput}
          <div
            className="attach-btn"
            title="Create a PowerPoint from your message"
            onClick={() => onGenerate("pptx")}
            style={{ opacity: !input.trim() || generating ? 0.4 : 1 }}
          >
            <Icon icon={Presentation} />
          </div>
          <div
            className="attach-btn"
            title="Create an Excel spreadsheet from your message"
            onClick={() => onGenerate("xlsx")}
            style={{ opacity: !input.trim() || generating ? 0.4 : 1 }}
          >
            <Icon icon={Table} />
          </div>
          <div
            className={`attach-btn ${searchMode ? "active-mode" : ""}`}
            title={searchMode ? "Web search mode ON — click to turn off" : "Search the web for current info"}
            onClick={onToggleSearch}
          >
            <Icon icon={Search} />
          </div>
          {!isIncognito && (
            <div
              className={`attach-btn ${imageOpen ? "active-mode" : ""}`}
              title={imageOpen ? "Image mode ON — click to close" : "Create an image"}
              onClick={onToggleImage}
            >
              <Icon icon={ImageIcon} />
            </div>
          )}
          {textarea}
          {sendBtn}
        </div>
      )}
    </div>
  );
}