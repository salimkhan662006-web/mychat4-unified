// Draws one formula with KaTeX. It is loaded only when an answer has a formula, and comes from our own site.
// KaTeX builds the elements itself (katex.render), so no text of the AI is ever read as HTML, and the page's security
// rules, which forbid style="…" in HTML, stay as strict as they are.
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

let katex = null;
let loading = null;
const waiting = new Set();

function subscribe(redraw) {
  waiting.add(redraw);
  loading ??= Promise.all([import("katex"), import("katex/dist/katex.min.css")])
    .then(([module]) => {
      katex = module.default;
      document.dispatchEvent(new Event("formulas-drawing"));
      waiting.forEach((f) => f());
      // useFollowChat: the text has another height once React has drawn them, and again when their letters arrive.
      const drawn = () => document.dispatchEvent(new Event("formulas-drawn"));
      setTimeout(() => { drawn(); document.fonts.ready.then(drawn); });
    })
    .catch(() => { loading = null; }); // offline: the formula stays as written, the next one tries again
  return () => waiting.delete(redraw);
}

// trust: false = no links, pictures or styles from a formula. maxSize and maxExpand stop one that would fill the page.
const RULES = { throwOnError: true, strict: "ignore", trust: false, maxSize: 20, maxExpand: 300 };

export default function Formula({ tex, display }) {
  const ref = useRef(null);
  const lib = useSyncExternalStore(subscribe, () => katex);

  useLayoutEffect(() => {
    const el = ref.current;
    try {
      if (!lib) throw null; // still loading
      lib.render(tex, el, { ...RULES, displayMode: display });
      el.classList.remove("raw");
    } catch {
      const sign = display ? "$$" : "$";
      el.textContent = lib ? sign + tex + sign : tex; // a mistake in the formula: show what the AI wrote
      el.classList.add("raw");
    }
  }, [lib, tex, display]);

  return <span ref={ref} className={display ? "md-math block" : "md-math"} />;
}
