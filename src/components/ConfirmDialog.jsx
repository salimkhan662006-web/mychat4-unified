// UP-1a: the styled confirm dialog. Mounted once in App.jsx as <ConfirmHost />.
// Esc or a click on the backdrop = Cancel. Enter = the focused button. Focus starts on Cancel,
// so a stray Enter never deletes anything. Tab stays inside the dialog.
import { useEffect, useRef, useState } from "react";
import { answerConfirm, setConfirmListener } from "../confirm";

export default function ConfirmHost() {
  const [opts, setOpts] = useState(null);
  const cancelRef = useRef(null);
  const okRef = useRef(null);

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
        // keep focus on the two buttons
        e.preventDefault();
        (document.activeElement === cancelRef.current ? okRef : cancelRef).current?.focus();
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
        <div className="cf-actions">
          <button type="button" ref={cancelRef} className="cf-btn cf-cancel" onClick={() => close(false)}>
            {opts.cancelLabel || "Cancel"}
          </button>
          <button
            type="button"
            ref={okRef}
            className={`cf-btn ${danger ? "cf-danger" : "cf-ok"}`}
            onClick={() => close(true)}
          >
            {opts.confirmLabel || "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}
