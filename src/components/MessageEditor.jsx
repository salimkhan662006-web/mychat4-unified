// Editing a message you sent. Sending it replaces the message and everything after it.
import { useEffect, useRef, useState } from "react";

export default function MessageEditor({ text, hasMore, onCancel, onSend }) {
  const [draft, setDraft] = useState(text);
  const boxRef = useRef(null);
  useEffect(() => {
    const box = boxRef.current;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  }, []);
  const send = () => draft.trim() && onSend(draft.trim());
  return (
    <div className="msg-row user editing">
      <div className="msg-editor">
        <textarea
          ref={boxRef}
          value={draft}
          rows={2}
          aria-label="Edit your message"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onCancel();
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="msg-editor-foot">
          <span>{hasMore ? "This replaces the answer and everything after it. " : "This replaces the answer. "}The earlier version stays in this chat.</span>
          <button type="button" className="bx-btn ghost small" onClick={onCancel}>Cancel</button>
          <button type="button" className="bx-btn primary small" disabled={!draft.trim()} onClick={send}>Send</button>
        </div>
      </div>
    </div>
  );
}
