// Image Meter panel (SU-3). Opens upward above the input bar (a bottom sheet on phones).
//
// Order of use, on purpose, so money is never spent by accident:
//   1. pick a size tier (E cheapest ... A best) and a shape (ratio)
//   2. write BOTH notes: Positive (what to show) and Negative (what to leave out)
//   3. "Build prompt": the notes are rewritten into one positive prompt you can read and edit. Costs nothing.
//   4. "Generate": only possible while the prompt matches the current notes, tier and ratio.
// Tiers, prices, pixel sizes and limits all come from the server (GET /images/status), so there is one source of truth.
import { useState, useEffect } from "react";
import { X, Lock } from "lucide-react";
import { getImageStatus, buildImagePrompt, startImage } from "../api";
import Icon from "./Icon";
import { ReceiptRow } from "./Receipt";
import { TIER_ORDER, RATIO_ORDER, MODEL_LABEL, usd } from "./imageKinds";

// chat: the id of the open chat, for the data receipt (Exodus step 5). null = the chat has no message yet.
export default function ImagePanel({ open, onClose, onStarted, busy, chat = null }) {
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [tier, setTier] = useState("E");
  const [ratio, setRatio] = useState("1:1");
  const [positive, setPositive] = useState("");
  const [negative, setNegative] = useState("");
  const [built, setBuilt] = useState(null); // { prompt, key, cost_usd, width, height, receipt }
  const [promptDraft, setPromptDraft] = useState("");
  const [building, setBuilding] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(null); // the receipt of a prompt build that gave no prompt

  // Fresh numbers every time the panel opens.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadError("");
    getImageStatus()
      .then((d) => {
        if (!cancelled) setInfo(d);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === "Escape") onClose && onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const lim = info?.limits || {};
  const minPos = lim.min_positive ?? 15;
  const maxPos = lim.max_positive ?? 600;
  const minNeg = lim.min_negative ?? 5;
  const maxNeg = lim.max_negative ?? 400;
  const minPrompt = lim.min_prompt ?? 20;
  const maxPrompt = lim.max_prompt ?? 1200;

  const pos = positive.trim();
  const neg = negative.trim();
  const key = `${tier}|${ratio}|${pos}|${neg}`;
  const stale = !!built && built.key !== key;
  const tierInfo = info?.tiers?.[tier];
  const size = info?.sizes?.[tier]?.[ratio];
  const isKlein = tierInfo?.model === "klein";
  const quotaLeft = tierInfo ? (isKlein ? info.klein_left_today : info.trial_left) : 0;

  // Why a button is off, in plain words. The first reason is shown under the buttons.
  const blockers = [];
  if (!info) blockers.push(loadError ? "Images aren't available right now." : "Loading…");
  else {
    if (!info.available) blockers.push("Images aren't set up on the server yet.");
    else if (!info.open_today) blockers.push("Image creation is paused for today for everyone (daily budget). It resets at midnight UTC.");
    if (tierInfo && !tierInfo.open) blockers.push(`Tier ${tier} is part of the paid plan, which doesn't exist yet. Pick E, D or C.`);
    else if (tierInfo && quotaLeft <= 0) {
      blockers.push(isKlein ? "You've used today's free klein images. They reset at midnight UTC." : "You've used your free flex images. Pick tier E or D.");
    }
  }
  if (pos.length < minPos) blockers.push(`Positive note: ${minPos - pos.length} more character${minPos - pos.length === 1 ? "" : "s"} needed (what to show).`);
  if (neg.length < minNeg) blockers.push(`Negative note: ${minNeg - neg.length} more character${minNeg - neg.length === 1 ? "" : "s"} needed (what to leave out).`);
  if (busy) blockers.push("An image is already being made. Wait for it to finish.");

  const canBuild = blockers.length === 0 && !building && !starting;
  const promptLen = promptDraft.trim().length;
  const generateBlockers = [...blockers];
  if (!built) generateBlockers.push("Build the prompt first.");
  else if (stale) generateBlockers.push("Your notes, tier or ratio changed. Build the prompt again.");
  else if (promptLen < minPrompt || promptLen > maxPrompt) generateBlockers.push(`The prompt must be ${minPrompt} to ${maxPrompt} characters.`);
  const canGenerate = generateBlockers.length === 0 && !building && !starting;
  const why = !canGenerate ? generateBlockers[0] : "";

  async function handleBuild() {
    if (!canBuild) return;
    setError("");
    setFailed(null);
    setBuilding(true);
    try {
      const receipt = { id: crypto.randomUUID(), chat }; // the prompt and the picture share one receipt
      const r = await buildImagePrompt(pos, neg, ratio, tier, receipt);
      setBuilt({ prompt: r.prompt, key, cost_usd: r.cost_usd, width: r.width, height: r.height, asked: receipt, receipt: r.receipt });
      setPromptDraft(r.prompt);
    } catch (err) {
      setError(err.message);
      setFailed(err.receipt || null);
    } finally {
      setBuilding(false);
    }
  }

  async function handleGenerate() {
    if (!canGenerate) return;
    setError("");
    setStarting(true);
    try {
      const prompt = promptDraft.trim();
      const r = await startImage(pos, neg, prompt, ratio, tier, built.asked);
      setBuilt(null);
      setPromptDraft("");
      if (onStarted) {
        onStarted({
          jobId: r.job_id, tier: r.tier, ratio: r.ratio, model: r.model,
          width: r.width, height: r.height, cost_usd: r.cost_usd, prompt, receipt: built.receipt,
        });
      }
    } catch (err) {
      setError(err.message);
      getImageStatus().then(setInfo).catch(() => {}); // the numbers may have changed
    } finally {
      setStarting(false);
    }
  }

  const price = built && !stale ? built.cost_usd : size?.cost_usd;

  return (
    <div className="img-panel" role="dialog" aria-label="Create an image">
      <div className="img-head">
        <div className="img-title">Create an image</div>
        {info && (
          <div className="img-quota">
            Free klein today: <strong>{info.klein_left_today}</strong> left · Flex trial: <strong>{info.trial_left}</strong> left
          </div>
        )}
        <button className="img-x" onClick={onClose} aria-label="Close">
          <Icon icon={X} size={14} />
        </button>
      </div>

      {loadError && <div className="img-error">{loadError}</div>}
      {info && info.available && !info.open_today && (
        <div className="img-error">Image creation is paused for today for everyone (daily budget). It resets at midnight UTC.</div>
      )}

      <div className="img-label">Size tier</div>
      <div className="img-tiers">
        {TIER_ORDER.map((t) => {
          const ti = info?.tiers?.[t];
          const sz = info?.sizes?.[t]?.[ratio];
          if (!ti || !sz) return null;
          const closed = !ti.open;
          return (
            <button
              key={t}
              type="button"
              className={`img-tier ${tier === t ? "on" : ""} ${closed ? "closed" : ""}`}
              aria-pressed={tier === t}
              disabled={closed}
              onClick={() => setTier(t)}
              title={closed ? "Part of the paid plan" : `${ti.name}: ${MODEL_LABEL[ti.model]}`}
            >
              <span className="img-tier-letter">{t}</span>
              <span className="img-tier-name">{ti.name}</span>
              <span className="img-tier-meta">
                {MODEL_LABEL[ti.model]} · {closed ? <><Icon icon={Lock} size={10} className="ico-inline" />Paid plan</> : usd(sz.cost_usd)}
              </span>
              <span className="img-tier-meta">{sz.width}×{sz.height}</span>
            </button>
          );
        })}
      </div>

      <div className="img-label">Shape</div>
      <div className="img-ratios">
        {RATIO_ORDER.map((r) => (
          <button
            key={r}
            type="button"
            className={`img-ratio ${ratio === r ? "on" : ""}`}
            aria-pressed={ratio === r}
            title={info?.ratios?.[r]?.label || r}
            onClick={() => setRatio(r)}
          >
            {r}
          </button>
        ))}
      </div>

      <div className="img-label">
        Positive note <span className="img-count">{pos.length} / {maxPos}</span>
      </div>
      <textarea
        className="img-textarea"
        rows={2}
        maxLength={maxPos}
        placeholder="What to show. Be specific: subject, place, light, style."
        value={positive}
        onChange={(e) => setPositive(e.target.value)}
      />

      <div className="img-label">
        Negative note <span className="img-count">{neg.length} / {maxNeg}</span>
      </div>
      <textarea
        className="img-textarea"
        rows={2}
        maxLength={maxNeg}
        placeholder="What to leave out. It is rewritten into the prompt in positive words."
        value={negative}
        onChange={(e) => setNegative(e.target.value)}
      />

      {built && (
        <>
          <div className="img-label">
            Prompt to send {stale && <span className="img-stale">out of date</span>}
            <span className="img-count">{promptLen} / {maxPrompt}</span>
          </div>
          <textarea
            className="img-textarea prompt"
            rows={5}
            maxLength={maxPrompt}
            value={promptDraft}
            onChange={(e) => setPromptDraft(e.target.value)}
          />
          <div className="img-hint">You can edit this. Only this prompt goes to the image service.</div>
        </>
      )}

      {error && <div className="img-error">{error}</div>}
      <ReceiptRow receipt={failed || (built && !error ? built.receipt : null)} />

      <div className="img-actions">
        <button className="bx-btn ghost" disabled={!canBuild} onClick={handleBuild}>
          {building ? "Building…" : built ? "Rebuild prompt" : "Build prompt"}
        </button>
        <button className="bx-btn primary" disabled={!canGenerate} onClick={handleGenerate}>
          {starting ? "Starting…" : `Generate${price ? ` · ≈ ${usd(price)}` : ""}`}
        </button>
      </div>
      {why && <div className="img-why">{why}</div>}

      <div className="img-hint">
        Build prompt sends your two notes to an AI provider to rewrite them. Generate sends only the finished prompt and
        the picture size to Black Forest Labs. Nothing else is sent, and your notes, prompts and images are not stored by us.
        The picture is held for 10 minutes, so download what you want to keep. Never available in incognito chats.
      </div>
    </div>
  );
}
