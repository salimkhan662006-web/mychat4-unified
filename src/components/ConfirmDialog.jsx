// UP-1a: the styled confirm dialog. Mounted once in App.jsx as <ConfirmHost />.
// Esc or a click on the backdrop = Cancel. Enter = the focused button. Focus starts on Cancel,
// so a stray Enter never deletes anything. Tab stays inside the dialog.
// SEC-2 part 4: the second half of a double click, or an Enter that is still held down, belongs to what opened the
// dialog. It closed the dialog before anyone could see it, so clicks and Enter count only after a moment.
import { useEffect, useRef, useState } from "react";
import { answerConfirm, setConfirmListener } from "../confirm";

const MOMENT = 500; // ms

export default function ConfirmHost() {
  const [opts, setOpts] = useState(null);
  const cancelRef = useRef(null);
  const okRef = useRef(null);
  const extraRef = useRef(null);
  const since = useRef(0);

  useEffect(() => setConfirmListener((o) => setOpts(o)), []);

  const tooSoon = () => performance.now() - since.current < MOMENT;

  function choose(ok) {
    if (!tooSoon()) close(ok);
  }

  function close(ok) {
    setOpts(null);
    answerConfirm(ok);
  }

  useEffect(() => {
    if (!opts) return;
    const prev = document.activeElement;
    since.current = performance.now();
    cancelRef.current?.focus();
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        close(false);
      } else if ((e.key === "Enter" || e.key === " ") && (e.repeat || tooSoon())) {
        e.preventDefault();
      } else if (e.key === "Tab") {
        // keep focus on the buttons
        e.preventDefault();
        const all = [cancelRef.current, extraRef.current, okRef.current].filter(Boolean);
        all[(all.indexOf(document.activeElement) + (e.shiftKey ? all.length - 1 : 1)) % all.length]?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [opts]);

  if (!opts) return null;
  const danger = opts.danger !== false;

  return (
    <div className="cf-overlay" onMouseDown={(e) => {
      if (e.target !== e.currentTarget) return;
      e.preventDefault(); // the focus stays on the buttons
      choose(false);
    }}>
      <div className="cf-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cf-title" aria-describedby="cf-msg">
        <div className="cf-title" id="cf-title">{opts.title || "Are you sure?"}</div>
        {opts.message && <div className="cf-message" id="cf-msg">{opts.message}</div>}
        <div className={`cf-actions ${opts.extraLabel ? "three" : ""}`}>
          <button type="button" ref={cancelRef} className={`cf-btn ${opts.cancelIsBest ? "cf-danger" : "cf-cancel"}`} onClick={() => choose(false)}>
            {opts.cancelLabel || "Cancel"}
          </button>
          {opts.extraLabel && <button type="button" ref={extraRef} className="cf-btn cf-cancel" onClick={() => choose("extra")}>{opts.extraLabel}</button>}
          <button
            type="button"
            ref={okRef}
            className={`cf-btn ${opts.cancelIsBest ? "cf-cancel" : danger ? "cf-danger" : "cf-ok"}`}
            onClick={() => choose(true)}
          >
            {opts.confirmLabel || "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}
