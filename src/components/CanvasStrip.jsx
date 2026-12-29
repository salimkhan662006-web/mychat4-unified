// Canvas C1: the canvases of this chat, one chip each, under the top bar. Nothing is shown when there are none, or when
// the only one is open beside the chat.
import { SquareCode } from "lucide-react";
import Icon from "./Icon";

export default function CanvasStrip({ canvases, openId, onOpen }) {
  if (!canvases.length || (canvases.length === 1 && canvases[0].id === openId)) return null;
  return (
    <div className="cv-strip" role="group" aria-label="Canvases of this chat">
      {canvases.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`cv-chip ${c.id === openId ? "on" : ""}`}
          aria-pressed={c.id === openId}
          title={`Open the canvas "${c.title}"`}
          onClick={() => onOpen(c.id)}
        >
          <Icon icon={SquareCode} size={14} />
          <span>{c.title}</span>
        </button>
      ))}
    </div>
  );
}
