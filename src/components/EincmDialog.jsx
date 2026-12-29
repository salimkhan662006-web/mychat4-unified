// Enhanced Incognito Mode — "end session" dialog: save to a file, or delete for good.

import { FileDown, Trash2 } from "lucide-react";
import Icon from "./Icon";
import { press } from "../press";

export default function EincmDialog({ onSave, onDelete, onCancel }) {
  return (
    <div className="eincm-overlay" onClick={onCancel}>
      <div className="eincm-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="eincm-title">End this incognito session</div>
        <div className="eincm-desc">
          This chat was never saved anywhere. Choose what happens to it now.
        </div>

        <div className="eincm-option" {...press(onSave)}>
          <div className="eincm-option-icon"><Icon icon={FileDown} size={22} /></div>
          <div>
            <div className="eincm-option-title">Compressed Save</div>
            <div className="eincm-option-desc">
              Download this chat as a file you keep — readable as text, and you
              can drag it back into IsahiriAI later to pick up right where you left off.
            </div>
          </div>
        </div>

        <div className="eincm-option danger" {...press(onDelete)}>
          <div className="eincm-option-icon"><Icon icon={Trash2} size={22} /></div>
          <div>
            <div className="eincm-option-title">Standard Delete</div>
            <div className="eincm-option-desc">
              Gone for good, right now. Nothing is kept anywhere.
            </div>
          </div>
        </div>

        <div className="eincm-cancel" {...press(onCancel)}>
          Keep chatting instead
        </div>
      </div>
    </div>
  );
}