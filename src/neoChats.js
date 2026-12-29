// NeoXA: the list of chats for its menu, and the chats that are open as tabs above the conversation.
import { useEffect, useState } from "react";
import { listConversations } from "./api";

const MAX_TABS = 5;

// `on` = NeoXA is showing. The list is read again when another chat opens and when `again` changes.
export function useNeoChats(on, userId, chatId, again) {
  const [list, setList] = useState([]);
  const [tabs, setTabs] = useState({ user: null, ids: [] });

  useEffect(() => {
    if (!on || !userId) return;
    let left = false;
    listConversations()
      .then((all) => !left && setList(all || []))
      .catch((err) => console.warn("Chats for the menu unavailable (non-fatal):", err.message));
    return () => { left = true; };
  }, [on, userId, chatId, again]);

  const ids = tabs.user === userId ? tabs.ids : [];
  if (userId && chatId && (tabs.user !== userId || !tabs.ids.includes(chatId))) {
    setTabs({ user: userId, ids: [...ids, chatId].slice(-MAX_TABS) });
  }
  const close = (id) => setTabs({ user: userId, ids: ids.filter((x) => x !== id) });
  return { list, tabs: ids, close };
}
