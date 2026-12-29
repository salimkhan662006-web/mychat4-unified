// NeoXA: Ctrl K (Mac: Command K) and Ctrl J anywhere in the app.
import { useEffect, useRef } from "react";

export const MAC = /Mac|iPhone|iPad/.test(navigator.platform);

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
