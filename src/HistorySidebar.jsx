import { useState, useEffect } from "react";
import { VenetianMask, MessageSquare, Pin, Trash2, X, Package, Download, Palette, User, Activity, Timer } from "lucide-react";
import {
  listConversations,
  updateConversation,
  deleteConversation,
} from "./api";
import Icon from "./components/Icon";
import VaultStrip from "./components/VaultStrip";
import { confirmDialog } from "./confirm";
import NeoGlobe from "./components/NeoGlobe";
import { useLook } from "./useLook";
import PageStyle from "./components/PageStyle";
import { press, pressRow } from "./press";

export default function HistorySidebar({
  open,
  onClose,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onStartIncognito,
  incognitoSessions,
  vaultStatus,
  onVaultSetup,
  onVaultUnlock,
  onVaultLock,
  onVaultErase,
  tools, // what the menu of this screen doesn't have already: "incognito", "workforces", "import", "settings"
  onOpenBoxes,
  onOpenSettings,
  importFileRef,
  onImportFile,
}) {
  const look = useLook(); // NeoXA and AcentXE show the limits under Usage
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) fetchConversations();
  }, [open]);

  async function fetchConversations() {
    setLoading(true);
    setError("");
    try {
      const data = await listConversations();
      setConversations(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleTogglePin(e, conv) {
    e.stopPropagation();
    try {
      await updateConversation(conv.id, { pinned: !conv.pinned });
      fetchConversations();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(e, conv) {
    e.stopPropagation();
    const ok = await confirmDialog({
      title: "Delete this chat?",
      message: `"${conv.title}" and all its messages and canvases will be deleted. This can't be undone.`,
      confirmLabel: "Delete chat",
    });
    if (!ok) return;
    try {
      await deleteConversation(conv.id);
      fetchConversations();
      if (activeConversationId === conv.id) onNewChat();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!open) return null;

  const pinned = conversations.filter((c) => c.pinned);
  const unpinned = conversations.filter((c) => !c.pinned);

  return (
    <div className="history-sidebar-overlay" onClick={onClose}>
      <div className="history-sidebar" onClick={(e) => e.stopPropagation()}>
        <NeoGlobe />
        <div className="hs-header">
          <div className="hs-title">My chats</div>
          <button type="button" className="btn-bare hs-close" aria-label="Close" onClick={onClose}><Icon icon={X} size={14} /></button>
        </div>

        {tools.length > 0 && (
          <div className="hs-actions">
            {tools.includes("incognito") && (
              <button type="button" className="btn-bare hs-action-btn ghost" onClick={onStartIncognito}>
                <Icon icon={VenetianMask} size={18} />Incognito
              </button>
            )}
            {tools.includes("workforces") && (
              <button type="button" className="btn-bare hs-action-btn ghost" onClick={onOpenBoxes}>
                <Icon icon={Package} size={18} />Workforces
              </button>
            )}
            {tools.includes("import") && (
              <label className="hs-action-btn ghost">
                <Icon icon={Download} size={18} />Import
                <input ref={importFileRef} type="file" accept=".mchat,.txt" onChange={onImportFile} className="sr-only" />
              </label>
            )}
          </div>
        )}

        {error && <div className="hs-error">{error}</div>}

        <div className="hs-list">
          <VaultStrip
            status={vaultStatus}
            onSetup={onVaultSetup}
            onUnlock={onVaultUnlock}
            onLock={onVaultLock}
            onErase={onVaultErase}
          />

          {incognitoSessions.length > 0 && (
            <>
              <div className="hs-section-label">
                {vaultStatus === "unlocked" ? "Incognito (vault unlocked)" : "Incognito (this session only)"}
              </div>
              {incognitoSessions.map((s) => (
                <div
                  key={s.id}
                  className={`hs-item incognito ${activeConversationId === s.id ? "active" : ""}`}
                  {...press(() => onSelectConversation(s.id, true))}
                >
                  <Icon icon={VenetianMask} size={14} className="hs-item-icon" />
                  <span className="hs-item-title">{s.title}</span>
                  <span className="hs-item-badge">{s.vaulted ? "Vault" : "Incognito"}</span>
                </div>
              ))}
            </>
          )}

          {loading && <div className="hs-loading">Loading chats…</div>}

          {!loading && pinned.length > 0 && (
            <>
              <div className="hs-section-label">Pinned</div>
              {pinned.map((c) => (
                <ConversationRow
                  key={c.id}
                  conv={c}
                  active={activeConversationId === c.id}
                  onSelect={() => onSelectConversation(c.id, false, c.box_id || null)}
                  onTogglePin={(e) => handleTogglePin(e, c)}
                  onDelete={(e) => handleDelete(e, c)}
                />
              ))}
            </>
          )}

          {!loading && unpinned.length > 0 && (
            <>
              <div className="hs-section-label">Recent</div>
              {unpinned.map((c) => (
                <ConversationRow
                  key={c.id}
                  conv={c}
                  active={activeConversationId === c.id}
                  onSelect={() => onSelectConversation(c.id, false, c.box_id || null)}
                  onTogglePin={(e) => handleTogglePin(e, c)}
                  onDelete={(e) => handleDelete(e, c)}
                />
              ))}
            </>
          )}

          {!loading && conversations.length === 0 && incognitoSessions.length === 0 && (
            <div className="hs-empty">No chats yet — start one to see it here.</div>
          )}
        </div>

        {tools.includes("settings") && (
          <div className="hs-foot">
            <button type="button" className="btn-bare" onClick={() => onOpenSettings("appearance")}><Icon icon={Palette} size={18} />Look</button>
            <button type="button" className="btn-bare" onClick={() => onOpenSettings("usage")}><Icon icon={Activity} size={18} />Usage</button>
            {look === "redrosex" && <button type="button" className="btn-bare" onClick={() => onOpenSettings("limits")}><Icon icon={Timer} size={18} />Limits</button>}
            <button type="button" className="btn-bare" onClick={() => onOpenSettings("account")}><Icon icon={User} size={18} />Account</button>
          </div>
        )}
      </div>

      <PageStyle css={`
        .history-sidebar-overlay {
          position: fixed; inset: 0; z-index: 90;
          background: rgb(var(--shade-rgb) / 0.5);
          backdrop-filter: blur(3px);
        }

        .history-sidebar {
          position: absolute; top: 0; left: 0; height: 100%; width: 340px;
          background: var(--panel); border-right: 1px solid rgb(var(--accent-rgb) / 0.2);
          display: flex; flex-direction: column;
          box-shadow: 30px 0 60px rgb(var(--shade-rgb) / 0.5);
        }

        .hs-foot { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--line); }
        .hs-foot button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 52px; font-size: 12px; color: var(--text-soft); }

        .hs-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 18px 20px; border-bottom: 1px solid rgb(var(--accent-rgb) / 0.1);
        }

        .hs-title {
          font-family: var(--font-display); font-weight: 600;
          font-size: 15px; color: var(--text-strong);
        }

        .hs-close {
          width: 26px; height: 26px; border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; color: var(--text-muted); font-size: 12px;
          border: 1px solid rgb(var(--accent-rgb) / 0.15);
        }

        .hs-close:hover { background: rgb(var(--accent-rgb) / 0.1); color: var(--accent-ink); }

        .hs-actions { display: flex; gap: 8px; padding: 14px 20px; }

        .hs-action-btn {
          padding: 9px 14px; border-radius: 10px; font-size: 12.5px;
          font-weight: 500; cursor: pointer; text-align: center;
          transition: all 0.2s; flex: 1;
        }

        .hs-action-btn.small { flex: none; }

        .hs-action-btn.primary {
          background: var(--accent);
          color: var(--on-accent); box-shadow: 0 0 14px rgb(var(--accent-rgb) / 0.35);
        }

        .hs-action-btn.ghost {
          background: rgb(var(--tint-rgb) / 0.03); border: 1px solid rgb(var(--accent-rgb) / 0.2);
          color: var(--accent-ink-dim);
        }

        .hs-action-btn.ghost:hover { background: rgb(var(--accent-rgb) / 0.08); }

        .hs-action-btn.active {
          background: rgb(var(--accent-rgb) / 0.2); border: 1px solid var(--accent); color: var(--accent-ink);
        }

        .hs-error {
          margin: 0 20px 12px; padding: 10px 14px; font-size: 11.5px;
          background: rgb(var(--accent-rgb) / 0.1); border: 1px solid rgb(var(--accent-rgb) / 0.3);
          border-radius: 8px; color: var(--accent-ink);
        }

        .hs-list { flex: 1; overflow-y: auto; padding: 0 12px 20px; }
        .hs-list::-webkit-scrollbar { width: 4px; }
        .hs-list::-webkit-scrollbar-thumb { background: rgb(var(--accent-rgb) / 0.2); border-radius: 4px; }

        .hs-section-label {
          font-size: 10.5px; font-weight: 600; color: var(--text-muted);
          text-transform: uppercase; letter-spacing: 0.08em;
          padding: 12px 10px 6px;
        }

        .hs-loading, .hs-empty {
          color: var(--text-muted); font-size: 12.5px; text-align: center; padding: 30px 20px;
        }

        .hs-item {
          display: flex; align-items: center; gap: 10px;
          padding: 10px 12px; border-radius: 10px; cursor: pointer;
          margin-bottom: 2px; transition: all 0.15s; position: relative;
        }

        .hs-item:hover { background: rgb(var(--accent-rgb) / 0.06); }
        .hs-item.active { background: rgb(var(--accent-rgb) / 0.14); }

        .hs-item.incognito { background: rgb(var(--deep-rgb) / 0.08); }
        .hs-item.incognito.active { background: rgb(var(--deep-rgb) / 0.18); }

        .hs-item-icon { font-size: 13px; flex-shrink: 0; }

        .hs-item-title {
          flex: 1; font-size: 12.5px; color: var(--text-soft);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }

        .hs-item-badge {
          font-size: 9px; padding: 2px 6px; border-radius: 6px;
          background: rgb(var(--accent-rgb) / 0.15); color: var(--accent-ink-dim); flex-shrink: 0;
        }

        .hs-item-actions {
          display: flex; gap: 4px; opacity: 0; transition: opacity 0.15s; flex-shrink: 0;
        }

        .hs-item:hover .hs-item-actions, .hs-item:focus-within .hs-item-actions { opacity: 1; }

        .hs-item-action {
          width: 22px; height: 22px; border-radius: 6px;
          display: flex; align-items: center; justify-content: center;
          font-size: 11px; cursor: pointer; color: var(--text-muted);
        }

        .hs-item-action:hover { background: rgb(var(--accent-rgb) / 0.15); color: var(--accent-ink); }
        .hs-item-action.pinned { color: var(--accent-ink); }
      `} />
    </div>
  );
}

function ConversationRow({ conv, active, onSelect, onTogglePin, onDelete }) {
  return (
    <div className={`hs-item ${active ? "active" : ""}`} {...pressRow(onSelect)}>
      <Icon icon={conv.pinned ? Pin : MessageSquare} size={14} className="hs-item-icon" />
      <span className="hs-item-title">{conv.title}</span>
      <div className="hs-item-actions">
        <button type="button"
          className={`btn-bare hs-item-action ${conv.pinned ? "pinned" : ""}`}
          onClick={onTogglePin}
          title={conv.pinned ? "Unpin" : "Pin"}
        >
          <Icon icon={Pin} size={13} />
        </button>
        <button type="button" className="btn-bare hs-item-action" onClick={onDelete} title="Delete">
          <Icon icon={Trash2} size={13} />
        </button>
      </div>
    </div>
  );
}