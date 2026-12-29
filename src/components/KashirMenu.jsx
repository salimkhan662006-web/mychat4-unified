// KashirAX: the walnut menu across the top (computer) and the four tabs at the bottom (phone).
// Usage, Limits and About are tabs inside Look and Account; Import is under My chats.
import { MessageSquare, Package, Plus, Sprout, User } from "lucide-react";
import Icon from "./Icon";

function MenuItem({ id, page, title, onClick, children }) {
  return (
    <button type="button" className="btn-bare kx-item" title={title} aria-current={id && page === id ? "page" : undefined} onClick={onClick}>
      {children}
    </button>
  );
}

export default function KashirMenu({ page, onNew, onChat, onHistory, onWorkforces, onIncognito, onLook, onAccount }) {
  return (
    <header className="kx-top">
      <nav className="kx-menu" aria-label="Main">
        <b className="kx-brand">Isahiri<span>AI</span></b>
        <MenuItem title="New chat" onClick={onNew}><Icon icon={Plus} size={17} />New</MenuItem>
        <MenuItem id="chat" page={page} title="Your chat" onClick={onChat}>Chat</MenuItem>
        <MenuItem id="history" page={page} title="Chat history" onClick={onHistory}>My chats</MenuItem>
        <MenuItem id="workforces" page={page} title="Workforces" onClick={onWorkforces}>Workforces</MenuItem>
        <MenuItem id="incognito" page={page} title="Incognito chat" onClick={onIncognito}>Incognito</MenuItem>
        <MenuItem id="look" page={page} title="Settings" onClick={onLook}>Look</MenuItem>
        <MenuItem id="account" page={page} title="Account" onClick={onAccount}>Account</MenuItem>
      </nav>
    </header>
  );
}

export function KashirTabs({ page, onChat, onHistory, onWorkforces, onAccount }) {
  const tabs = [
    { on: page === "chat" || page === "incognito", icon: Sprout, word: "Chat", go: onChat },
    { on: page === "history", icon: MessageSquare, word: "My chats", go: onHistory },
    { on: page === "workforces", icon: Package, word: "Workforces", go: onWorkforces },
    { on: page === "look" || page === "account", icon: User, word: "Account", go: onAccount },
  ];
  return (
    <nav className="kx-tabs" aria-label="Main">
      {tabs.map((t) => (
        <button key={t.word} type="button" className="btn-bare kx-tab" aria-current={t.on ? "page" : undefined} onClick={t.go}>
          <Icon icon={t.icon} size={20} />{t.word}
        </button>
      ))}
    </nav>
  );
}
