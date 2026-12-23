// UP-1a: one styled confirm dialog for the whole app, replacing window.confirm().
// Call it anywhere:  if (!(await confirmDialog({ title, message, confirmLabel }))) return;
// It resolves true (confirmed) or false (cancelled). With `extraLabel` there is a third button, which resolves "extra".
// <ConfirmHost /> in App.jsx draws it.
let listener = null;
let pending = null; // { opts, resolve }

export function confirmDialog(opts) {
  return new Promise((resolve) => {
    // A second request while one is open cancels the first (never leaves a promise hanging).
    if (pending) pending.resolve(false);
    pending = { opts: opts || {}, resolve };
    if (listener) {
      listener(pending.opts);
    } else {
      // No host mounted (should not happen): fall back to the browser's own box.
      const ok = window.confirm([opts?.title, opts?.message].filter(Boolean).join("\n\n"));
      pending = null;
      resolve(ok);
    }
  });
}

export function answerConfirm(ok) {
  const p = pending;
  pending = null;
  if (p) p.resolve(ok === "extra" ? ok : !!ok);
}

export function setConfirmListener(fn) {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}
