// The rail on the left: history, new chat, incognito, import, boxes,
// and the usage / account / appearance shortcuts. Each button is an icon with its word under it.
import { MessageSquare, Plus, VenetianMask, Package, Download, Timer, Activity, User, Palette } from "lucide-react";
import Icon from "./Icon";

function RailButton({ icon, word, title, on, onClick }) {
  return (
    <button type="button" className="btn-bare rail-item" title={title} aria-current={on ? "true" : undefined} onClick={onClick}>
      <span className={`history-dot ${on ? "active" : ""}`}><Icon icon={icon} /></span>
      <span className="rail-word">{word}</span>
    </button>
  );
}

export default function HistoryRail({
  isIncognito, importFileRef, onOpenHistory, onNewChat, onStartIncognito,
  onImportFile, onOpenSettings, onOpenBoxes,
}) {
  return (
    <div className="history-rail">
      <div className="history-curve"></div>
      <button type="button" className="btn-bare history-logo" onClick={onOpenHistory} title="Chat history">IA</button>
      <div className="history-items">
        <RailButton icon={MessageSquare} word="Chats" title="Chat history" on={!isIncognito} onClick={onOpenHistory} />
        <RailButton icon={Plus} word="New" title="New chat" onClick={onNewChat} />
        <RailButton icon={VenetianMask} word="Incognito" title="Incognito chat" on={isIncognito} onClick={onStartIncognito} />
        <RailButton icon={Package} word="Workforces" title="Workforces" onClick={onOpenBoxes} />
        <label className="rail-item" title="Import a saved .mchat file">
          <span className="history-dot"><Icon icon={Download} /></span>
          <span className="rail-word">Import</span>
          <input ref={importFileRef} type="file" className="sr-only" accept=".mchat,.txt" onChange={onImportFile} />
        </label>
      </div>
      <div className="history-rail-bottom">
        <RailButton icon={Timer} word="Limits" title="Rate limits" onClick={() => onOpenSettings("limits")} />
        <RailButton icon={Activity} word="Usage" title="Usage" onClick={() => onOpenSettings("usage")} />
        <RailButton icon={Palette} word="Look" title="Settings" onClick={() => onOpenSettings("appearance")} />
        <RailButton icon={User} word="Account" title="Account" onClick={() => onOpenSettings("account")} />
      </div>
    </div>
  );
}