// UP-1a: the small action bar under the newest AI reply: Copy and Regenerate.
// Regenerate asks the same question again; the new answer takes the old one's place
// (the old one stays behind the arrows, see MessageTools) and counts as a new message.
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
          title="Ask the same question again; the new answer replaces this one (counts as a new message)"
        >
          <Icon icon={RotateCcw} size={13} />
          <span>Regenerate</span>
        </button>
      )}
    </div>
  );
}
