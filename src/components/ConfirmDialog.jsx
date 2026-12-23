// UP-1a: the styled confirm dialog. Mounted once in App.jsx as <ConfirmHost />.
// Esc or a click on the backdrop = Cancel. Enter = the focused button. Focus starts on Cancel,
// so a stray Enter never deletes anything. Tab stays inside the dialog.
import { useEffect, useRef, useState } from "react";
import { answerConfirm, setConfirmListener } from "../confirm";

export default function ConfirmHost() {
  const [opts, setOpts] = useState(null);
  const cancelRef = useRef(null);
  const okRef = useRef(null);
  const extraRef = useRef(null);

  useEffect(() => setConfirmListener((o) => setOpts(o)), []);

  function close(ok) {
    setOpts(null);
    answerConfirm(ok);
  }

  useEffect(() => {
    if (!opts) return;
    const prev = document.activeElement;
    cancelRef.current?.focus();
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        close(false);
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
    <div className="cf-overlay" onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
      <div className="cf-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cf-title" aria-describedby="cf-msg">
        <div className="cf-title" id="cf-title">{opts.title || "Are you sure?"}</div>
        {opts.message && <div className="cf-message" id="cf-msg">{opts.message}</div>}
        <div className={`cf-actions ${opts.extraLabel ? "three" : ""}`}>
          <button type="button" ref={cancelRef} className={`cf-btn ${opts.cancelIsBest ? "cf-danger" : "cf-cancel"}`} onClick={() => close(false)}>
            {opts.cancelLabel || "Cancel"}
          </button>
          {opts.extraLabel && <button type="button" ref={extraRef} className="cf-btn cf-cancel" onClick={() => close("extra")}>{opts.extraLabel}</button>}
          <button
            type="button"
            ref={okRef}
            className={`cf-btn ${opts.cancelIsBest ? "cf-cancel" : danger ? "cf-danger" : "cf-ok"}`}
            onClick={() => close(true)}
          >
            {opts.confirmLabel || "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}
