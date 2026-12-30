// The small row under a message: Edit (your own messages), and the arrows to earlier versions once an answer was
// regenerated or a message was edited.
import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import Icon from "./Icon";

export default function MessageTools({ message, quiet, onEdit, onVersion }) {
  const v = message.versions;
  if (!v && !onEdit) return null;
  const what = message.role === "user" ? "message" : "answer";
  return (
    <div className={`msg-tools ${quiet && !v ? "quiet" : ""}`}>
      {v && (
        <div className="msg-versions" role="group" aria-label={`Versions of this ${what}`}>
          <button type="button" className="md-copy-btn msg-action-btn" disabled={v.at === 0} onClick={() => onVersion(v.owner, v.at - 1)} aria-label={`Earlier ${what}`} title={`Earlier ${what}`}>
            <Icon icon={ChevronLeft} size={13} />
          </button>
          <span role="status">{v.at + 1} of {v.count}</span>
          <button type="button" className="md-copy-btn msg-action-btn" disabled={v.at === v.count - 1} onClick={() => onVersion(v.owner, v.at + 1)} aria-label={`Newer ${what}`} title={`Newer ${what}`}>
            <Icon icon={ChevronRight} size={13} />
          </button>
        </div>
      )}
      {onEdit && (
        <button type="button" className="md-copy-btn msg-action-btn msg-edit" onClick={onEdit} aria-label="Edit" title="Change this message and ask again">
          <Icon icon={Pencil} size={13} />
          <span>Edit</span>
        </button>
      )}
      {message.past && v && <span className="msg-past">Earlier version. The chat goes on from the newest one.</span>}
    </div>
  );
}
