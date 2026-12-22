// Canvas C3: a message box inside the canvas. On a phone it sits at the bottom, because the chat is covered.
// On a computer it appears under the lines you select in the code.
import { useState } from "react";
import { ArrowUp, Square, X } from "lucide-react";
import Icon from "./Icon";
import { linesText, MAX_REQUEST } from "../canvasAsk";

export default function CanvasAsk({ title, lines, onDropLines, onAsk, working, onStop, disabled }) {
  const [text, setText] = useState("");
  const ready = !!text.trim() && !working && !disabled;

  async function send() {
    if (!ready) return;
    if (await onAsk(text.trim())) setText(""); // after a problem the words stay, to change them or try again
  }

  return (
    <div className="cv-ask">
      <div className="cv-ask-chips">
        {title && <span className="cv-target">Canvas: {title}</span>}
        {lines && (
          <span className="cv-target">
            {linesText(lines)}
            <button type="button" aria-label="Ask about the whole canvas instead" title="Ask about the whole canvas instead" onClick={onDropLines}><Icon icon={X} size={13} /></button>
          </span>
        )}
      </div>
      <div className="cv-ask-row">
        <textarea
          rows={1}
          value={text}
          maxLength={MAX_REQUEST}
          disabled={working || disabled}
          aria-label={lines ? "Ask about the selected lines" : "Ask for a change"}
          placeholder={lines ? "Ask about these lines…" : "Ask for a change…"}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation(); // the code editor around it must not act on these keys
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
            if (e.key === "Escape" && lines) onDropLines();
          }}
        />
        {working ? (
          <button type="button" className="cv-btn strong" onClick={onStop}><Icon icon={Square} size={12} /> Stop</button>
        ) : (
          <button type="button" className="cv-btn strong" aria-label="Ask" disabled={!ready} onClick={send}>{title ? <Icon icon={ArrowUp} size={16} /> : "Ask"}</button>
        )}
      </div>
    </div>
  );
}
