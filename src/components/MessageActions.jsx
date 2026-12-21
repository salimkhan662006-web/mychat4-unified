// UP-1a: the small action bar under the newest AI reply: Copy and Regenerate.
// Regenerate asks the same question again; the new answer appears BELOW the old one
// (both stay saved, so a reload shows the same thing) and counts as a new message.
import { RotateCcw } from "lucide-react";
import Icon from "./Icon";
import { CopyButton } from "./Markdown";

export default function MessageActions({ text, onRegenerate }) {
  return (
    <div className="msg-actions">
      <CopyButton text={text} className="msg-action-btn" />
      {onRegenerate && (
        <button
          type="button"
          className="md-copy-btn msg-action-btn"
          onClick={onRegenerate}
          title="Ask the same question again for a new answer (counts as a new message)"
        >
          <Icon icon={RotateCcw} size={13} />
          <span>Regenerate</span>
        </button>
      )}
    </div>
  );
}
