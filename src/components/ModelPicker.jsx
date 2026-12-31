// Small model chooser above the input bar (SU-2), with the thinking-level control (UP-2a).
// "Auto" is the free fallback chain. Free models are remembered on this device.
// A Frontier model is metered: it shows how many free trial messages are left
// and locks itself when they run out.
// Thinking: Low / Mid / High / Max. Each model offers only some of them (the server says which, in
// model.thinking); the rest are greyed out. A level the model does not offer is answered at the nearest lower one.
// The control sits inside the opened menu; the chip shows the model and the level.
// UP-2b: each model in the menu shows its capability chips (model.caps from the server: "vision", "code") and the
// thinking levels it offers. The server decides the flags; the picker only shows them.
import { useState, useEffect, useRef } from "react";
import { ChevronDown, Lock, Eye, Code, Brain, Gauge } from "lucide-react";
import Icon from "./Icon";
import { press } from "../press";
import { canSwitch, levelsOf } from "../thinking";

const LEVELS = [
  ["low", "Low"],
  ["mid", "Mid"],
  ["high", "High"],
  ["max", "Max"],
];

const CAP_CHIPS = {
  vision: { icon: Eye, label: "Images", title: "Reads pictures you attach" },
  code: { icon: Code, label: "Code", title: "Strong at writing and explaining code" },
};

function CapChips({ model }) {
  const caps = Array.isArray(model.caps) ? model.caps.filter((c) => CAP_CHIPS[c]) : [];
  const levels = Array.isArray(model.thinking) && model.thinking.length ? model.thinking : ["low"];
  const names = levels.map((id) => LEVELS.find(([l]) => l === id)?.[1]).filter(Boolean);
  return (
    <div className="md-caps">
      {caps.map((c) => (
        <span key={c} className={`md-cap md-cap-${c}`} title={CAP_CHIPS[c].title}>
          <Icon icon={CAP_CHIPS[c].icon} size={11} className="ico-inline" />
          {CAP_CHIPS[c].label}
        </span>
      ))}
      <span className="md-cap md-cap-think" title="Thinking levels this model offers">
        <Icon icon={Brain} size={11} className="ico-inline" />
        {names.join(" · ")}
      </span>
    </div>
  );
}

function ThinkingControl({ offered, value, onChange, disabled, maxLockedReason, className }) {
  return (
    <div className={`md-think ${className}`} role="group" aria-label="Thinking level">
      <span className="md-think-label">Thinking</span>
      {LEVELS.map(([id, label]) => {
        const has = offered.includes(id);
        const locked = id === "max" && has && !!maxLockedReason;
        const off = !has || locked || disabled;
        const title = !has
          ? "This model doesn't offer this level"
          : locked
          ? maxLockedReason
          : id === "low"
          ? "Quick answers"
          : id === "max"
          ? "Deepest thinking. Costs the most."
          : "Thinks longer. Uses more of your daily quota.";
        return (
          <button
            key={id}
            type="button"
            className={`md-think-btn ${value === id ? "on" : ""}`}
            aria-pressed={value === id}
            disabled={off}
            title={title}
            onClick={() => onChange && onChange(id)}
          >
            {label}
            {locked && <Icon icon={Lock} size={10} className="ico-inline md-think-lock" />}
          </button>
        );
      })}
    </div>
  );
}

export default function ModelPicker({ models, frontierInfo, value, onChange, disabled, thinking = "low", onThinking, shows = false, onShows }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [open]);

  // Nothing to choose between: stay out of the way.
  if (!models || models.length < 2) return null;

  const current = models.find((m) => m.id === value) || models[0];
  const trialLeft = frontierInfo?.trial_left ?? 0;
  const trialTotal = frontierInfo?.trial_total ?? 0;
  const frontierReady = !!frontierInfo?.available && trialLeft > 0;
  const isFrontier = current.tier === "frontier";
  const offered = levelsOf(current, shows);
  const showThinking = !!onThinking && offered.length > 1;
  const switchable = !!onShows && canSwitch(models);
  const shown = !shows
    ? "What the AI wrote before its answer"
    : !current.shown_levels?.length
    ? `Not with ${current.label}. Qwen4 and Kimi can.`
    : current.id === "auto"
    ? "Auto asks Qwen4 first, because it can show it"
    : "Live while it thinks, then one closed line";
  const maxLockedReason = isFrontier && !frontierReady ? "Your free trial messages are used up." : "";

  const hint =
    thinking === "low"
      ? ""
      : isFrontier
      ? thinking === "max"
        ? "Uses one of your free trial messages, and costs the most."
        : "Uses one of your free trial messages, like any Frontier message."
      : "Thinks longer. A daily limit applies; past it, answers use Low.";

  function choose(m) {
    if (m.tier === "frontier" && !frontierReady) return;
    onChange(m.id);
    setOpen(false);
  }

  const control = (className) => (
    <ThinkingControl
      offered={offered}
      value={thinking}
      onChange={onThinking}
      disabled={disabled}
      maxLockedReason={maxLockedReason}
      className={className}
    />
  );

  return (
    <div className="md-wrap" ref={wrapRef}>
      <button type="button"
        className={`btn-bare md-chip ${isFrontier ? "frontier" : ""} ${disabled ? "disabled" : ""}`}
        onClick={() => !disabled && setOpen((o) => !o)}
        title="Choose which AI model answers, and how long it thinks"
        aria-expanded={open}
      >
        <Icon icon={Gauge} size={15} />
        <span>{current.label}{showThinking && `, ${LEVELS.find(([id]) => id === thinking)?.[1].toLowerCase()}`}</span>
        {isFrontier && <span className="md-chip-count">{trialLeft} left</span>}
        <span className="md-chip-caret"><Icon icon={ChevronDown} size={12} /></span>
      </button>

      {open && (
        <div className="md-menu">
          {models.map((m) => {
            const locked = m.tier === "frontier" && !frontierReady;
            return (
              <div
                key={m.id}
                className={`md-item ${m.id === current.id ? "active" : ""} ${locked ? "locked" : ""}`}
                {...press(() => choose(m))}
              >
                <div className="md-item-top">
                  <span className="md-item-label">{m.label}</span>
                  {m.tier === "frontier" ? (
                    <span className="md-tag frontier">Frontier</span>
                  ) : (
                    <span className="md-tag">Free</span>
                  )}
                </div>
                <div className="md-item-blurb">{m.blurb}</div>
                <CapChips model={m} />
                {m.tier === "frontier" && (
                  <div className="md-item-note">
                    {!frontierInfo?.available
                      ? "Not set up yet."
                      : trialLeft > 0
                      ? `${trialLeft} of ${trialTotal} free trial messages left. Uses real credit.`
                      : "Free trial used. Part of the paid plan."}
                  </div>
                )}
              </div>
            );
          })}
          {(showThinking || switchable) && (
            <div className="md-menu-think">
              {showThinking && control("in-menu")}
              {showThinking && hint && <div className="md-think-hint">{hint}</div>}
              {switchable && (
                <button type="button" className="btn-bare th-switch" role="switch" aria-checked={shows} aria-label="Show the thinking" disabled={disabled} onClick={() => onShows(!shows)}>
                  <span>Show the thinking<small>{shown}</small></span>
                  <span className="th-knob"><i /></span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
