// Canvas C3: the small card under a chat answer that built or changed a canvas.
import { useContext } from "react";
import { SquareCode } from "lucide-react";
import Icon from "./Icon";
import { CanvasCards } from "../canvasContext";
import { kindLabel } from "../canvasKinds";
import { placesText } from "../canvasAsk";

export default function CanvasCard({ card }) {
  const chat = useContext(CanvasCards);
  if (!chat) return null;
  const canvas = chat.items.find((c) => c.id === card.id);
  if (!canvas) return chat.loaded ? <div className="cv-card gone">This canvas was deleted.</div> : null;
  const changed = card.places > 0 && !card.made;
  return (
    <div className="cv-card">
      <Icon icon={SquareCode} size={18} />
      <div className="cv-card-text">
        <strong>{canvas.title}</strong>
        <small>{changed ? `Version ${card.version} · ${placesText(card.places)}` : `${kindLabel(canvas.lang)} · Version ${card.version}`}</small>
      </div>
      {changed && <button type="button" className="cv-btn" onClick={() => chat.onChanges(card.id, card.version)}>See changes</button>}
      <button type="button" className="cv-btn" onClick={() => chat.onOpen(card.id)}>Open</button>
    </div>
  );
}
