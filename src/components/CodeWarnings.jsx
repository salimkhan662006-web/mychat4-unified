// SEC-2 part 4: what codeCheck.js found, in plain words, above the code. `lead` = a sentence before the list.
import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import Icon from "./Icon";

const FEW = 2;

export default function CodeWarnings({ found, lead, onGoToLine, onFix, onClose }) {
  const [all, setAll] = useState(false);
  const shown = all ? found : found.slice(0, FEW);
  return (
    <div className="cv-warn" role="status">
      <Icon icon={TriangleAlert} size={15} />
      <div className="cv-warn-list">
        {lead && <div><strong>{lead}</strong></div>}
        {shown.map((f) => (
          <div key={`${f.id}${f.line}`}>
            <strong>Line {f.line}: {f.title}</strong> {f.why}{" "}
            <button type="button" className="cv-warn-link" onClick={() => onGoToLine(f.line)}>Go to line</button>
            {onFix && <button type="button" className="cv-warn-link" onClick={() => onFix(f)}>Ask the AI to fix it</button>}
          </div>
        ))}
        {found.length > shown.length && (
          <button type="button" className="cv-warn-link" onClick={() => setAll(true)}>Show {found.length - shown.length} more</button>
        )}
      </div>
      {onClose && <button type="button" className="cv-btn" onClick={onClose}>OK</button>}
    </div>
  );
}
