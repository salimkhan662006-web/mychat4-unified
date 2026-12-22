// UP-1a: starter pills on an empty chat. A pill never sends anything by itself:
// it fills the input with a starter sentence, or turns on the matching tool.
import { Table, Search, Image as ImageIcon, Package, Code, SquareCode } from "lucide-react";
import Icon from "./Icon";

const ICONS = { table: Table, search: Search, image: ImageIcon, workforce: Package, code: Code, canvas: SquareCode };

export default function StarterPills({ starters, hint }) {
  if (!starters || !starters.length) return null;
  return (
    <div className="starter-wrap">
      <div className="starter-pills">
        {starters.map((s) => (
          <button key={s.id} type="button" className="starter-pill" onClick={s.onClick} title={s.title}>
            <Icon icon={ICONS[s.icon] || Search} size={14} />
            <span>{s.label}</span>
          </button>
        ))}
      </div>
      {hint && <div className="starter-hint">{hint}</div>}
    </div>
  );
}
