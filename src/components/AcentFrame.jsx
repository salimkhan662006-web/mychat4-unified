// AcentXE: the white header, and "Map of this chat" beside the answers. The numbers in the chat itself are counted by
// acentxe.css, the same way: one for every message of yours.
import { useEffect, useState } from "react";
import { Activity, MessageSquare, Package, Palette, Plus, User, VenetianMask } from "lucide-react";
import Icon from "./Icon";

function Item({ id, page, icon, word, onClick }) {
  return (
    <button type="button" className="btn-bare ax-item" title={word} aria-current={id && page === id ? "page" : undefined} onClick={onClick}>
      <Icon icon={icon} size={16} /><span>{word}</span>
    </button>
  );
}

export function AcentHead({ page, onNew, onHistory, onWorkforces, onIncognito, onUsage, onLook, onAccount }) {
  return (
    <header className="ax-top">
      <div className="brand-mark">Isahiri<span>AI</span></div>
      <nav className="ax-nav" aria-label="Main">
        <Item id="history" page={page === "chat" ? "history" : page} icon={MessageSquare} word="Chats" onClick={onHistory} />
        <Item icon={Plus} word="New" onClick={onNew} />
        <Item id="workforces" page={page} icon={Package} word="Workforces" onClick={onWorkforces} />
        <Item id="incognito" page={page} icon={VenetianMask} word="Incognito" onClick={onIncognito} />
        <span className="ax-gap" />
        <Item id="usage" page={page} icon={Activity} word="Usage" onClick={onUsage} />
        <Item id="look" page={page} icon={Palette} word="Look" onClick={onLook} />
        <Item id="account" page={page} icon={User} word="Account" onClick={onAccount} />
      </nav>
    </header>
  );
}

const spot = (id) => document.getElementById(`msg-${id}`);

// One question needs no map: it is on the screen already.
export function AcentMap({ messages }) {
  const asked = messages.filter((m) => m.role === "user");
  const [here, setHere] = useState(null); // the question whose answer is on the screen
  const ids = asked.map((m) => m.id).join();

  useEffect(() => {
    const list = document.querySelector(".messages");
    if (!list) return;
    function look() {
      const line = list.getBoundingClientRect().top + 120;
      const above = ids.split(",").filter((id) => (spot(id)?.getBoundingClientRect().top ?? Infinity) <= line);
      setHere(above[above.length - 1] || ids.split(",")[0]);
    }
    look();
    list.addEventListener("scroll", look, { passive: true });
    return () => list.removeEventListener("scroll", look);
  }, [ids]);

  if (asked.length < 2) return null;
  return (
    <nav className="ax-map" aria-label="Map of this chat">
      <h2>Map of this chat</h2>
      <ol>
        {asked.map((m) => (
          <li key={m.id}>
            <button type="button" className="btn-bare" aria-current={String(m.id) === here ? "true" : undefined} onClick={() => spot(m.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              <span>{m.content || "Picture"}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
