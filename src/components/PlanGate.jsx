// SEC-2 part 3: the strip at the top of the chat for a person without a running plan: where the invitation code goes.
// Someone with a plan sees nothing, except in the last three days of a trial. The backend decides who gets in; this
// strip only says so.
import { useEffect, useState } from "react";
import { getMyAccess, redeemCode } from "../api";

const DAY = 86400000;

function endText(iso) {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
}

export default function PlanGate({ userId, retry }) {
  const [access, setAccess] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0); // goes up when a plan ends while the page is open

  useEffect(() => {
    let live = true;
    let timer;
    let pause = 4000;
    function load(triesLeft) {
      getMyAccess()
        .then((a) => live && setAccess({ ...a, readAt: Date.now() }))
        .catch((err) => {
          console.warn("Plan unavailable (non-fatal):", err.message);
          if (!live || triesLeft < 1) return; // the server may still be waking up
          timer = setTimeout(() => load(triesLeft - 1), pause);
          pause *= 2;
        });
    }
    load(6);
    return () => { live = false; clearTimeout(timer); };
  }, [userId, retry, round]);

  const endsAt = access?.state === "active" ? access.ends_at : null;
  useEffect(() => {
    if (!endsAt) return undefined;
    const left = new Date(endsAt).getTime() - Date.now();
    if (left > 20 * DAY) return undefined; // longer than a browser timer can wait
    const timer = setTimeout(() => setRound((n) => n + 1), Math.max(left, 0) + 5000);
    return () => clearTimeout(timer);
  }, [endsAt, round]);

  async function submit(e) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      setAccess({ ...(await redeemCode(code)), readAt: Date.now() });
      setCode("");
      setStarted(true);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) setRound((n) => n + 1); // there is a plan already: show the page as it is
    } finally {
      setBusy(false);
    }
  }

  if (!access) return null;

  if (access.state === "active") {
    const soon = access.ends_at && new Date(access.ends_at).getTime() - access.readAt < 3 * DAY;
    if (!started && !soon) return null;
    return (
      <div className={`plan-gate ${started ? "good" : ""}`} role="status">
        <span>
          {started ? "Welcome! Your trial has started. It runs until " : `Your ${access.plan === "trial" ? "trial" : "plan"} ends on `}
          {endText(access.ends_at)}.
        </span>
        {started && <button type="button" className="cv-btn" onClick={() => setStarted(false)}>Close</button>}
      </div>
    );
  }

  const trialOver = access.state === "ended" && access.plan === "trial";
  return (
    <form className="plan-gate" onSubmit={submit}>
      <span>
        <strong>
          {access.state === "none" ? "Enter your invitation code to start." : trialOver ? "Your trial has ended." : "Your plan has ended."}
        </strong>{" "}
        {access.state === "none"
          ? "It starts a free trial with AI. Without a code you can look around, but not send or save anything."
          : "You can still read, download and delete everything you have. AI and saving are off."}
      </span>
      {access.plan !== "subscriber" && (
        <div className="plan-gate-row">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={trialOver ? "New invitation code" : "XXXX-XXXX-XXXX"}
            aria-label="Invitation code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
          />
          <button type="submit" className="cv-btn strong" disabled={busy || !code.trim()}>{busy ? "Checking…" : "Use code"}</button>
        </div>
      )}
      {error && <div className="plan-gate-error" role="alert">{error}</div>}
    </form>
  );
}
