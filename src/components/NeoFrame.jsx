// NeoXA: the header with the search box, the menu on the left and the tabs of the open chats.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, Clock, CornerDownLeft, Download, FilePlus2, Image as ImageIcon, MessageSquare, Package, Palette, Plus, Search, SquareCode,
  Timer, User, VenetianMask, X,
} from "lucide-react";
import Icon from "./Icon";
import { listBoxes } from "../api";

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const keyName = (letter) => (MAC ? `⌘ ${letter}` : `Ctrl ${letter}`);

export function NeoHead({ onSearch, onLook, page }) {
  return (
    <header className="nx-head">
      <div className="brand-mark">Isahiri<span>AI</span></div>
      <button type="button" className="btn-bare nx-search" onClick={onSearch} aria-haspopup="dialog">
        <Icon icon={Search} size={16} /><span>Go to a chat, a workforce or a command</span><kbd>{keyName("K")}</kbd>
      </button>
      <button type="button" className="btn-bare nx-look" aria-current={page === "look" ? "page" : undefined} onClick={onLook}>
        <Icon icon={Palette} size={17} />Look
      </button>
    </header>
  );
}

function NavItem({ id, page, icon, word, hint, onClick }) {
  return (
    <button type="button" className="btn-bare nx-item" title={word} aria-current={id && page === id ? "page" : undefined} onClick={onClick}>
      <Icon icon={icon} size={17} /><span className="nx-word">{word}</span>{hint && <kbd>{hint}</kbd>}
    </button>
  );
}

// `recent`: the newest chats that are not open as a tab already
export function NeoNav({ page, recent, onOpenChat, onNew, onHistory, onWorkforces, onIncognito, onUsage, onAccount, importFileRef, onImportFile }) {
  return (
    <nav className="nx-nav" aria-label="Main">
      <NavItem icon={Plus} word="New chat" hint={keyName("J")} onClick={onNew} />
      <NavItem id="history" page={page === "chat" ? "history" : page} icon={MessageSquare} word="Chats" onClick={onHistory} />
      <NavItem id="workforces" page={page} icon={Package} word="Workforces" onClick={onWorkforces} />
      <NavItem id="incognito" page={page} icon={VenetianMask} word="Incognito" onClick={onIncognito} />
      <label className="nx-item" title="Import a saved .mchat file">
        <Icon icon={Download} size={17} /><span className="nx-word">Import</span>
        <input ref={importFileRef} type="file" className="sr-only" accept=".mchat,.txt" onChange={onImportFile} />
      </label>
      {recent.length > 0 && (
        <div className="nx-recent">
          <div className="nx-label">Recent</div>
          {recent.map((c) => (
            <button key={c.id} type="button" className="btn-bare nx-item" title={c.title} onClick={() => onOpenChat(c)}>
              <Icon icon={Clock} size={16} /><span className="nx-word">{c.title}</span>
            </button>
          ))}
        </div>
      )}
      <span className="nx-gap" />
      <NavItem id="usage" page={page} icon={Activity} word="Usage" onClick={onUsage} />
      <NavItem id="account" page={page} icon={User} word="Account" onClick={onAccount} />
    </nav>
  );
}

// tabs: [{ id, title, on }]. One open chat needs no tabs.
export function NeoTabs({ tabs, onOpen, onClose }) {
  if (tabs.length < 2) return null;
  return (
    <div className="nx-tabs" role="group" aria-label="Open chats">
      {tabs.map((t) => (
        <span key={t.id} className={`nx-tab ${t.on ? "on" : ""}`}>
          <button type="button" className="btn-bare" aria-pressed={t.on} title={t.title} onClick={() => !t.on && onOpen(t.id)}>{t.title}</button>
          <button type="button" className="btn-bare nx-x" aria-label={`Close the tab ${t.title}. The chat stays.`} title="Close this tab. The chat stays." onClick={() => onClose(t.id)}><Icon icon={X} size={13} /></button>
        </span>
      ))}
    </div>
  );
}

// Ctrl K (Mac: Command K) and Ctrl J anywhere in the app.
export function useNeoKeys(on, { onSearch, onNew }) {
  const calls = useRef({ onSearch, onNew });
  useEffect(() => { calls.current = { onSearch, onNew }; });
  useEffect(() => {
    if (!on) return;
    function onKey(e) {
      if (!(MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) || e.shiftKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== "k" && key !== "j") return;
      if (document.querySelector("dialog[open]:not(.nx-command), .cf-overlay, .vault-overlay, .eincm-overlay")) return; // a question waits for its answer
      e.preventDefault();
      e.stopPropagation();
      if (key === "k") calls.current.onSearch();
      else calls.current.onNew();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [on]);
}

const PER_GROUP = 5;

export function NeoCommand({ chats, go, onClose }) {
  const ref = useRef(null);
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const [boxes, setBoxes] = useState([]);

  useEffect(() => {
    let left = false;
    ref.current.showModal(); // the browser keeps the focus inside and closes it with Escape
    listBoxes().then((all) => !left && setBoxes(all || [])).catch((err) => console.warn("Workforces for the search unavailable:", err.message));
    return () => { left = true; };
  }, []);

  const found = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const fits = (x) => words.every((w) => `${x.label} ${x.also || ""}`.toLowerCase().includes(w));
    const groups = [
      ["Workforces", boxes.map((b) => ({ id: `b${b.id}`, icon: Package, label: b.title, run: () => go.workforce(b.id) }))],
      ["Chats", chats.map((c) => ({ id: `c${c.id}`, icon: MessageSquare, label: c.title, run: () => go.chat(c) }))],
      ["Commands", [
        { id: "new", icon: Plus, label: "New chat", run: go.newChat },
        ...boxes.map((b) => ({ id: `n${b.id}`, icon: Plus, label: `New chat with ${b.title}`, quiet: true, run: () => go.newWith(b.id) })),
        { id: "web", icon: Search, label: "Search the web", run: () => go.tool("search") },
        ...(go.incognitoOn ? [] : [
          { id: "canvas", icon: SquareCode, label: "New canvas", also: "web page python code", run: () => go.tool("canvas") },
          { id: "image", icon: ImageIcon, label: "Create an image", also: "picture", run: () => go.tool("image") },
        ]),
        { id: "work", icon: FilePlus2, label: "All workforces", run: go.workforces },
        { id: "inc", icon: VenetianMask, label: "Incognito chat", run: go.incognito },
        { id: "look", icon: Palette, label: "Look", also: "settings appearance aesthetic text size", run: () => go.settings("appearance") },
        { id: "usage", icon: Activity, label: "Usage", also: "settings", run: () => go.settings("usage") },
        { id: "limits", icon: Timer, label: "Limits", also: "settings rate", run: () => go.settings("limits") },
        { id: "account", icon: User, label: "Account", also: "settings log out", run: () => go.settings("account") },
      ]],
    ];
    return groups
      .map(([name, items]) => [name, items.filter((x) => (words.length ? fits(x) : !x.quiet)).slice(0, name === "Commands" ? 8 : PER_GROUP)])
      .filter(([, items]) => items.length);
  }, [text, boxes, chats, go]);

  const flat = found.flatMap(([, items]) => items);
  const active = flat[Math.min(at, flat.length - 1)];
  useEffect(() => {
    ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active?.id]);

  function pick(item) {
    onClose();
    item.run();
  }
  function onKeyDown(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (flat.length) setAt((Math.min(at, flat.length - 1) + (e.key === "ArrowDown" ? 1 : flat.length - 1)) % flat.length);
    } else if (e.key === "Enter" && active && !e.nativeEvent.isComposing) {
      e.preventDefault();
      pick(active);
    }
  }

  return (
    <dialog ref={ref} className="nx-command" aria-label="Go to" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="nx-command-box">
        <div className="nx-command-top">
          <Icon icon={Search} size={17} />
          <input
            autoFocus role="combobox" aria-expanded="true" aria-controls="nx-found" aria-activedescendant={active ? `nx-${active.id}` : undefined}
            aria-label="Go to a chat, a workforce or a command" placeholder="Go to a chat, a workforce or a command" autoComplete="off" spellCheck={false}
            value={text} onChange={(e) => { setText(e.target.value); setAt(0); }} onKeyDown={onKeyDown}
          />
          <button type="button" className="btn-bare" onClick={() => ref.current.close()}><kbd>Esc</kbd></button>
        </div>
        <div className="nx-found" id="nx-found" role="listbox" aria-label="Results">
          {found.map(([name, items]) => (
            <div key={name} role="group" aria-label={name}>
              <div className="nx-label" aria-hidden="true">{name}</div>
              {items.map((x) => (
                <div key={x.id} id={`nx-${x.id}`} role="option" aria-selected={x === active} className="nx-result" onClick={() => pick(x)} onMouseMove={() => x !== active && setAt(flat.indexOf(x))}>
                  <Icon icon={x.icon} size={16} /><span>{x.label}</span>{x === active && <Icon icon={CornerDownLeft} size={15} />}
                </div>
              ))}
            </div>
          ))}
          {!flat.length && <p className="nx-none" role="status">Nothing has this name. The search looks at the titles of your chats, not at their text.</p>}
        </div>
      </div>
    </dialog>
  );
}
