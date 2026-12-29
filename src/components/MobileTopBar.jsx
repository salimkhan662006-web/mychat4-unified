// Phone top bar: the menu (chats, workforces, settings), the name, and a new chat.
// Under it, only when there is something to say: incognito, the attached workforce and the attached document.
import { VenetianMask, Menu, Plus, Search, Package, FileText, X } from "lucide-react";
import Icon from "./Icon";

export default function MobileTopBar({
  isIncognito, onEndIncognito, onOpenHistory, onNewChat, onSearch, boxAttached, onDetachBox, onOpenBox, activeDoc, onClearDoc,
}) {
  return (
    <div className="mobile-top">
      <div className="mt-row">
        <button type="button" className="btn-bare mt-btn" onClick={onOpenHistory} title="Chats and menu"><Icon icon={Menu} size={20} /></button>
        <div className="brand-mark">Isahiri<span>AI</span></div>
        {onSearch && <button type="button" className="btn-bare mt-btn" onClick={onSearch} title="Go to a chat, a workforce or a command"><Icon icon={Search} size={19} /></button>}
        <button type="button" className="btn-bare mt-btn" onClick={onNewChat} title="New chat"><Icon icon={Plus} size={20} /></button>
      </div>

      {(isIncognito || boxAttached || activeDoc) && (
        <div className="mt-pills">
          {isIncognito && (
            <div className="incognito-badge">
              <Icon icon={VenetianMask} size={14} /> Incognito, not saved
              <button type="button" className="btn-bare incognito-end-btn" onClick={onEndIncognito}>End</button>
            </div>
          )}
          {boxAttached && (
            <div className="active-doc-pill">
              <button type="button" className="btn-bare pill-open" onClick={onOpenBox} title="Open this workforce">
                <Icon icon={Package} size={14} /> Workforce attached
              </button>
              <button type="button" className="btn-bare pill-clear" aria-label="Detach" onClick={onDetachBox}><Icon icon={X} size={12} /></button>
            </div>
          )}
          {activeDoc && (
            <div className="active-doc-pill">
              <Icon icon={FileText} size={14} /> {activeDoc.fileName}
              <button type="button" className="btn-bare pill-clear" aria-label="Remove" onClick={onClearDoc}><Icon icon={X} size={12} /></button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
