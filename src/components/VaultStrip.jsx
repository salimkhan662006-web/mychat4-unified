// Small strip for the top of the Incognito section in the history sidebar.
// status: "checking" | "unsupported" | "none" | "locked" | "unlocked"

import { ShieldOff, ShieldCheck, Lock, Unlock } from "lucide-react";
import Icon from "./Icon";
import PageStyle from "./PageStyle";

export default function VaultStrip({ status, onSetup, onUnlock, onLock, onErase }) {
  if (status === "checking") return null;

  if (status === "unsupported") {
    return (
      <div className="vs-strip">
        <span className="vs-text"><Icon icon={ShieldOff} size={13} className="ico-inline" />Vault unavailable in this browser. Incognito stays memory-only.</span>
      </div>
    );
  }

  return (
    <div className="vs-strip">
      {status === "none" && (
        <>
          <span className="vs-text"><Icon icon={ShieldCheck} size={13} className="ico-inline" />Keep incognito chats across sessions, encrypted on this device.</span>
          <button type="button" className="btn-bare vs-btn primary" onClick={onSetup}>Set up</button>
        </>
      )}

      {status === "locked" && (
        <>
          <span className="vs-text"><Icon icon={Lock} size={13} className="ico-inline" />Vault locked. Incognito chats are memory-only.</span>
          <button type="button" className="btn-bare vs-btn primary" onClick={onUnlock}>Unlock</button>
          <button type="button" className="btn-bare vs-btn" onClick={onErase}>Erase</button>
        </>
      )}

      {status === "unlocked" && (
        <>
          <span className="vs-text"><Icon icon={Unlock} size={13} className="ico-inline" />Vault unlocked. Incognito chats auto-save, encrypted.</span>
          <button type="button" className="btn-bare vs-btn" onClick={onLock}>Lock</button>
          <button type="button" className="btn-bare vs-btn" onClick={onErase}>Erase</button>
        </>
      )}

      <PageStyle css={`
        .vs-strip {
          display: flex; align-items: center; flex-wrap: wrap; gap: 6px;
          margin: 4px 0 8px; padding: 9px 10px; border-radius: 10px;
          background: rgba(139,26,26,0.1); border: 1px solid rgba(255,46,46,0.18);
        }
        .vs-text { flex: 1 1 100%; font-size: 11px; color: #C9938D; line-height: 1.4; }
        .vs-btn {
          font-size: 11px; padding: 4px 10px; border-radius: 8px; cursor: pointer;
          color: #E0A8A3; border: 1px solid rgba(255,46,46,0.25);
          background: rgba(255,255,255,0.03);
        }
        .vs-btn:hover { background: rgba(255,46,46,0.12); }
        .vs-btn.primary {
          background: linear-gradient(135deg, #FF2E2E, #8B1A1A); color: #0a0202;
          border: none; font-weight: 600;
        }
      `} />
    </div>
  );
}