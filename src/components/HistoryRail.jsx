// The rail on the left: history, new chat, incognito, import, boxes,
// and the usage / account / settings shortcuts.
import { MessageSquare, Plus, VenetianMask, Package, Download, Timer, Activity, User, Settings } from "lucide-react";
import Icon from "./Icon";

export default function HistoryRail({
  isIncognito, importFileRef, onOpenHistory, onNewChat, onStartIncognito,
  onImportFile, onOpenSettings, onOpenBoxes,
}) {
  return (
    <div className="history-rail">
      <div className="history-curve"></div>
      <button type="button" className="btn-bare history-logo" onClick={onOpenHistory} title="Chat history">IA</button>
      <div className="history-items">
        <button type="button" className={`btn-bare history-dot ${!isIncognito ? "active" : ""}`} title="Chat history" onClick={onOpenHistory}>
          <Icon icon={MessageSquare} />
        </button>
        <button type="button" className="btn-bare history-dot" title="New chat" onClick={onNewChat}><Icon icon={Plus} /></button>
        <button type="button" className={`btn-bare history-dot ${isIncognito ? "active incognito" : ""}`} title="Incognito chat" onClick={onStartIncognito}>
          <Icon icon={VenetianMask} />
        </button>
        <button type="button" className="btn-bare history-dot" title="Workforces" onClick={onOpenBoxes}><Icon icon={Package} /></button>
        <label className="history-dot" title="Import a saved .mchat file">
          <Icon icon={Download} />
          <input ref={importFileRef} type="file" accept=".mchat,.txt" onChange={onImportFile} style={{ display: "none" }} />
        </label>
      </div>
      <div className="history-rail-bottom">
        <button type="button" className="btn-bare history-dot" title="Rate limits" onClick={() => onOpenSettings("limits")}><Icon icon={Timer} /></button>
        <button type="button" className="btn-bare history-dot" title="Usage" onClick={() => onOpenSettings("usage")}><Icon icon={Activity} /></button>
        <button type="button" className="btn-bare history-dot" title="Account" onClick={() => onOpenSettings("account")}><Icon icon={User} /></button>
        <button type="button" className="btn-bare history-dot" title="Settings" onClick={() => onOpenSettings("appearance")}><Icon icon={Settings} /></button>
      </div>
    </div>
  );
}