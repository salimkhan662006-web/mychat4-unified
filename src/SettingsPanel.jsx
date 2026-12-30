import { useState, useEffect } from "react";
import {
  Activity,
  Timer,
  Palette,
  User,
  Info,
  RefreshCw,
  X,
  MessageSquare,
  FileText,
  Search,
  Presentation,
  Lightbulb,
  Layers,
  Image as ImageIcon,
  PenLine,
  ShieldCheck,
  GitBranch,
} from "lucide-react";
import AccountSection from "./AccountSection";
import NeoGlobe from "./components/NeoGlobe";
import { useLook } from "./useLook";
import AppearanceSection from "./AppearanceSection";
import { getUsage, getRateLimits } from "./api";
import Icon from "./components/Icon";
import { BUILD_ID } from "./version";
import AcentUsage from "./components/AcentUsage";
import PageStyle from "./components/PageStyle";
import { press } from "./press";
import { aiName, requests } from "./aiNames";

// Friendly names for each feature in the "What you used" list.
const ENDPOINT_LABELS = {
  chat: "Chat",
  agent: "Documents",
  search: "Web search",
  document_gen: "Slides & sheets",
  box_suggest: "Workforce suggestions",
  group_suggest: "Group suggestions",
  image_prompt: "Image prompts",
  "/canvas-ai": "Canvas",
  "/verify": "Answer checks",
  "/exodus-change": "Changes for GitHub",
};
const ENDPOINT_ICONS = {
  chat: MessageSquare,
  agent: FileText,
  search: Search,
  document_gen: Presentation,
  box_suggest: Lightbulb,
  group_suggest: Layers,
  image_prompt: ImageIcon,
  "/canvas-ai": PenLine,
  "/verify": ShieldCheck,
  "/exodus-change": GitBranch,
};

// Bar width as a percentage — safe when the total is zero.
function percentOf(part, total) {
  return total > 0 ? (part / total) * 100 : 0;
}

const SETTINGS_SECTIONS = [
  { id: "usage", label: "Usage", icon: Activity },
  { id: "limits", label: "Limits", icon: Timer },
  { id: "appearance", label: "Look", icon: Palette },
  { id: "account", label: "Account", icon: User },
  { id: "about", label: "About", icon: Info },
];

// KashirAX: a sheet with tabs, Look first
const TAB_SECTIONS = [
  SETTINGS_SECTIONS[2],
  SETTINGS_SECTIONS[0],
  SETTINGS_SECTIONS[1],
  SETTINGS_SECTIONS[3],
  SETTINGS_SECTIONS[4],
];

// NeoXA and AcentXE have Look, Usage and Account in their own menu, so a page has tabs only on a phone.
// Usage holds the limits too, and Account ends with About.
const PAGE_SECTIONS = [TAB_SECTIONS[0], TAB_SECTIONS[1], TAB_SECTIONS[3]];

export default function SettingsPanel({ open, onClose, initialSection = "usage", onSection }) {
  const look = useLook();
  const acent = look === "acentxe";
  const joined = look === "neoxa" || acent;
  const sections = joined ? PAGE_SECTIONS : look === "redrosex" ? SETTINGS_SECTIONS : TAB_SECTIONS;
  const [pickedSection, setActiveSection] = useState(initialSection);
  const activeSection = joined ? { limits: "usage", about: "account" }[pickedSection] || pickedSection : pickedSection;
  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState("");

  const [limits, setLimits] = useState(null);
  const [limitsLoading, setLimitsLoading] = useState(false);
  const [limitsError, setLimitsError] = useState("");

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection, open]);

  useEffect(() => {
    if (open && activeSection === "usage") {
      fetchUsage();
    }
    if (open && (activeSection === "limits" || (joined && activeSection === "usage"))) {
      fetchLimits();
    }
  }, [open, activeSection, joined]);

  async function fetchLimits() {
    setLimitsLoading(true);
    setLimitsError("");
    try {
      const data = await getRateLimits();
      setLimits(data);
    } catch (err) {
      setLimitsError(err.message);
    } finally {
      setLimitsLoading(false);
    }
  }

  async function fetchUsage() {
    setUsageLoading(true);
    setUsageError("");
    try {
      const data = await getUsage();
      setUsage(data);
    } catch (err) {
      setUsageError(err.message);
    } finally {
      setUsageLoading(false);
    }
  }

  if (!open) return null;

  const usagePart = (
    <>
      {usageLoading && (
        <div className="usage-loading">Loading usage data…</div>
      )}

      {usageError && (
        <div className="usage-error">
          Couldn't load usage data: {usageError}
          <div className="usage-retry" {...press(fetchUsage)}>Retry</div>
        </div>
      )}

      {usage && !usageLoading && (
        <>
          <div className="usage-summary-grid">
            <div className="usage-stat-card">
              <div className="usage-stat-value">{usage.total_requests.toLocaleString()}</div>
              <div className="usage-stat-label">Requests answered</div>
            </div>
            <div className="usage-stat-card">
              <div className="usage-stat-value">{usage.total_tokens.toLocaleString()}</div>
              <div className="usage-stat-label">Tokens in total</div>
            </div>
            <div className="usage-stat-card">
              <div className="usage-stat-value">{usage.total_prompt_tokens.toLocaleString()}</div>
              <div className="usage-stat-label">Tokens for your questions, files and chat so far</div>
            </div>
            <div className="usage-stat-card">
              <div className="usage-stat-value">{usage.total_completion_tokens.toLocaleString()}</div>
              <div className="usage-stat-label">Tokens for the answers</div>
            </div>
          </div>

          <div className="usage-section-label">Which AI answered</div>
          <div className="usage-provider-list">
            {Object.entries(usage.by_provider).map(([provider, stats]) => (
              <div key={provider} className="usage-provider-row">
                <div className="usage-provider-name">{aiName(provider)}</div>
                <div className="usage-provider-bar-track">
                  <div
                    className="usage-provider-bar-fill"
                    style={{
                      width: `${percentOf(stats.requests, usage.total_requests)}%`,
                    }}
                  ></div>
                </div>
                <div className="usage-provider-stats">
                  {requests(stats.requests)}, {stats.tokens.toLocaleString()} tokens
                </div>
              </div>
            ))}
          </div>

          <div className="usage-section-label">What you used</div>
          <div className="usage-provider-list">
            {Object.entries(usage.by_endpoint).map(([endpoint, stats]) => (
              <div key={endpoint} className="usage-provider-row">
                <div className="usage-provider-name">
                  {ENDPOINT_ICONS[endpoint] && <Icon icon={ENDPOINT_ICONS[endpoint]} size={13} className="ico-inline" />}{ENDPOINT_LABELS[endpoint] || endpoint}
                </div>
                <div className="usage-provider-bar-track">
                  <div
                    className="usage-provider-bar-fill alt"
                    style={{
                      width: `${percentOf(stats.requests, usage.total_requests)}%`,
                    }}
                  ></div>
                </div>
                <div className="usage-provider-stats">
                  {requests(stats.requests)}, {stats.tokens.toLocaleString()} tokens
                </div>
              </div>
            ))}
          </div>

          <div className="usage-note">
            These are your own numbers. Only counts and the thinking level are kept, never the text of your
            messages.{!joined && <> The app&apos;s daily limits start again at midnight UTC.</>}
          </div>
        </>
      )}
    </>
  );

  const limitsPart = (
    <>
      {limitsLoading && <div className="usage-loading">Loading rate limits…</div>}

      {limitsError && (
        <div className="usage-error">
          Couldn't load rate limits: {limitsError}
          <div className="usage-retry" {...press(fetchLimits)}>Retry</div>
        </div>
      )}

      {limits && !limitsLoading && (
        <>
          <div className="usage-note" style={{ marginTop: 0, marginBottom: 20 }}>
            {limits.reset_note}. These are the app&apos;s daily limits for each AI model,
            shared by everyone. When one is full, normal chat moves on to the next one.
          </div>

          <div className="limits-list">
            {Object.entries(limits.providers).map(([provider, stats]) => {
              const isHigh = stats.percent_used >= 80;
              const isMid = stats.percent_used >= 50 && stats.percent_used < 80;
              return (
                <div key={provider} className="limit-card">
                  <div className="limit-card-header">
                    <span className="limit-provider-name">{aiName(provider)}</span>
                    <span className={`limit-percent ${isHigh ? "high" : isMid ? "mid" : "low"}`}>
                      {stats.percent_used}%
                    </span>
                  </div>
                  <div className="limit-bar-track">
                    <div
                      className={`limit-bar-fill ${isHigh ? "high" : isMid ? "mid" : "low"}`}
                      style={{ width: `${Math.min(stats.percent_used, 100)}%` }}
                    ></div>
                  </div>
                  <div className="limit-card-footer">
                    <span>{stats.used.toLocaleString()} used</span>
                    <span>{stats.remaining.toLocaleString()} remaining of {stats.cap.toLocaleString()}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );

  const about = (
    <div className="settings-placeholder">
      IsahiriAI — built by Isahiri Enterprise.<br />
      Powered by Groq and OpenRouter with automatic fallback.<br />
      <span style={{ opacity: 0.7 }}>Build: {BUILD_ID}</span><br />
      <small>Picture credit: SRTM elevation data, courtesy of the U.S. Geological Survey.</small>
    </div>
  );

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className={`settings-panel ${joined ? "as-page" : ""}`} data-section={activeSection} onClick={(e) => e.stopPropagation()}>
        <NeoGlobe />
        <div className="settings-sidebar">
          <div className="settings-title">Settings</div>
          {sections.map((s) => (
            <div
              key={s.id}
              className={`settings-nav-item ${activeSection === s.id ? "active" : ""}`}
              {...press(() => { setActiveSection(s.id); onSection?.(s.id); })}
              aria-current={activeSection === s.id ? "page" : undefined}
            >
              <Icon icon={s.icon} size={16} />
              <span>{s.label}</span>
            </div>
          ))}
        </div>

        <div className="settings-content">
          <div className="settings-content-header">
            <div className="settings-content-title">
              {(joined ? sections : SETTINGS_SECTIONS).find((s) => s.id === activeSection)?.label}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {(activeSection === "usage" || activeSection === "limits") && (
                <button type="button"
                  className="btn-bare settings-close"
                  onClick={() => { if (activeSection === "usage") fetchUsage(); if (activeSection === "limits" || joined) fetchLimits(); }}
                  title="Refresh"
                >
                  <Icon icon={RefreshCw} size={14} />
                </button>
              )}
              <button type="button" className="btn-bare settings-close" aria-label="Close" onClick={onClose}><Icon icon={X} size={14} /></button>
            </div>
          </div>

          {activeSection === "usage" && !joined && <div className="settings-body">{usagePart}</div>}
          {activeSection === "limits" && <div className="settings-body">{limitsPart}</div>}
          {activeSection === "usage" && joined && (
            <div className="settings-body">
              {acent && usage && limits && !usageLoading && !limitsLoading
                ? <AcentUsage usage={usage} limits={limits} featureNames={ENDPOINT_LABELS} />
                : <>{usagePart}<div className="usage-section-label usage-today">What is left today</div>{limitsPart}</>}
            </div>
          )}

          {activeSection === "appearance" && <AppearanceSection />}

          {activeSection === "account" && <AccountSection about={joined ? about : null} />}

          {activeSection === "about" && <div className="settings-body">{about}</div>}
        </div>
      </div>
      {look === "neoxa" && activeSection === "appearance" && (
        <aside className="nx-side nx-preview" onClick={(e) => e.stopPropagation()}>
          <h2>Preview</h2>
          <div className="msg-row user"><div className="msg-bubble">How do I start with Python?</div></div>
          <div className="msg-row ai"><div className="msg-bubble">Install it from python.org, then write your first script.</div></div>
          <p>Changes show at once and are kept on this device.</p>
        </aside>
      )}

      <PageStyle css={`
        .settings-overlay {
          position: fixed; inset: 0; z-index: 100;
          background: rgb(var(--shade-rgb) / 0.7);
          display: flex; align-items: center; justify-content: center;
          backdrop-filter: blur(4px);
        }

        .settings-panel {
          width: 780px; max-width: 92vw; height: 560px; max-height: 86vh;
          background: var(--panel); border: 1px solid rgb(var(--accent-rgb) / 0.2);
          border-radius: 20px; display: flex; overflow: hidden;
          box-shadow: 0 0 60px rgb(var(--accent-rgb) / 0.15), 0 20px 60px rgb(var(--shade-rgb) / 0.6);
        }

        .settings-sidebar {
          width: 200px; flex-shrink: 0;
          background: rgb(var(--tint-rgb) / 0.02);
          border-right: 1px solid rgb(var(--accent-rgb) / 0.12);
          padding: 20px 12px;
        }

        .settings-title {
          font-family: var(--font-display); font-weight: 600;
          font-size: 15px; color: var(--text-strong); padding: 4px 12px 16px;
        }

        .settings-nav-item {
          display: flex; align-items: center; gap: 10px;
          padding: 10px 12px; border-radius: 10px; cursor: pointer;
          font-size: 13px; color: var(--text-muted); margin-bottom: 2px;
          transition: all 0.15s;
        }

        .settings-nav-item:hover { background: rgb(var(--accent-rgb) / 0.06); color: var(--accent-ink-dim); }

        .settings-nav-item.active {
          background: rgb(var(--accent-rgb) / 0.14); color: var(--accent-ink);
          box-shadow: inset 0 0 0 1px rgb(var(--accent-rgb) / 0.25);
        }

        .settings-content { flex: 1; display: flex; flex-direction: column; overflow: hidden; }

        .settings-content-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 18px 24px; border-bottom: 1px solid rgb(var(--accent-rgb) / 0.1);
        }

        .settings-content-title {
          font-family: var(--font-display); font-weight: 600;
          font-size: 16px; color: var(--text-strong);
        }

        .settings-close {
          width: 28px; height: 28px; border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; color: var(--text-muted); font-size: 13px;
          border: 1px solid rgb(var(--accent-rgb) / 0.15); transition: all 0.15s;
        }

        .settings-close:hover { background: rgb(var(--accent-rgb) / 0.1); color: var(--accent-ink); }

        .settings-body { flex: 1; overflow-y: auto; padding: 24px; }

        .settings-body::-webkit-scrollbar { width: 5px; }
        .settings-body::-webkit-scrollbar-thumb { background: rgb(var(--accent-rgb) / 0.2); border-radius: 4px; }

        .settings-placeholder {
          color: var(--text-muted); font-size: 13px; line-height: 1.7;
          padding: 20px; background: rgb(var(--tint-rgb) / 0.02);
          border-radius: 12px; border: 1px dashed rgb(var(--accent-rgb) / 0.15);
        }

        .usage-loading, .usage-error {
          color: var(--text-muted); font-size: 13px; padding: 20px; text-align: center;
        }

        .usage-error { color: var(--accent-ink); }

        .usage-retry {
          display: inline-block; margin-top: 10px; padding: 6px 16px;
          background: rgb(var(--accent-rgb) / 0.12); border: 1px solid rgb(var(--accent-rgb) / 0.3);
          border-radius: 8px; cursor: pointer; color: var(--accent-ink); font-size: 12px;
        }

        .usage-summary-grid {
          display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px;
          margin-bottom: 28px;
        }

        .usage-stat-card {
          background: rgb(var(--accent-rgb) / 0.05); border: 1px solid rgb(var(--accent-rgb) / 0.15);
          border-radius: 12px; padding: 14px 16px;
        }

        .usage-stat-value {
          font-family: var(--font-display); font-size: 22px; font-weight: 700;
          color: var(--text); letter-spacing: -0.02em;
        }

        .usage-stat-label { font-size: 11px; color: var(--text-muted); margin-top: 4px; }

        .usage-section-label {
          font-size: 11px; font-weight: 600; color: var(--text-muted);
          text-transform: uppercase; letter-spacing: 0.08em;
          margin: 20px 0 10px;
        }

        .usage-provider-list { display: flex; flex-direction: column; gap: 10px; }

        .usage-provider-row {
          display: flex; align-items: center; gap: 12px;
          background: rgb(var(--tint-rgb) / 0.02); border: 1px solid rgb(var(--accent-rgb) / 0.1);
          border-radius: 10px; padding: 10px 14px;
        }

        .usage-provider-name {
          width: 130px; flex-shrink: 0; font-size: 12.5px; font-weight: 500;
          color: var(--accent-ink-dim);
        }

        .usage-provider-bar-track {
          flex: 1; height: 6px; background: rgb(var(--tint-rgb) / 0.05);
          border-radius: 4px; overflow: hidden;
        }

        .usage-provider-bar-fill {
          height: 100%; background: linear-gradient(90deg, var(--accent), var(--accent-deep));
          border-radius: 4px; transition: width 0.4s ease;
        }

        .usage-provider-bar-fill.alt {
          background: linear-gradient(90deg, var(--accent-soft), var(--accent-mid));
        }

        .usage-provider-stats {
          font-size: 11px; color: var(--text-muted); font-family: monospace;
          white-space: nowrap; min-width: 190px; text-align: right; flex-shrink: 0;
        }

        .usage-note {
          margin-top: 24px; font-size: 11.5px; color: var(--text-muted);
          line-height: 1.6; padding: 14px 16px;
          background: rgb(var(--tint-rgb) / 0.02); border-radius: 10px;
        }

        .limits-list { display: flex; flex-direction: column; gap: 14px; }

        .limit-card {
          background: rgb(var(--tint-rgb) / 0.02); border: 1px solid rgb(var(--accent-rgb) / 0.12);
          border-radius: 12px; padding: 16px;
        }

        .limit-card-header {
          display: flex; align-items: center; justify-content: space-between;
          margin-bottom: 10px;
        }

        .limit-provider-name {
          font-family: var(--font-display); font-weight: 600;
          font-size: 14px; color: var(--text);
        }

        .limit-percent { font-size: 13px; font-weight: 600; font-family: monospace; }
        .limit-percent.low { color: var(--good); }
        .limit-percent.mid { color: var(--warn); }
        .limit-percent.high { color: var(--accent-soft); }

        .limit-bar-track {
          height: 8px; background: rgb(var(--tint-rgb) / 0.05);
          border-radius: 5px; overflow: hidden; margin-bottom: 10px;
        }

        .limit-bar-fill {
          height: 100%; border-radius: 5px; transition: width 0.4s ease;
        }

        .limit-bar-fill.low { background: linear-gradient(90deg, var(--good), var(--good)); }
        .limit-bar-fill.mid { background: linear-gradient(90deg, var(--warn), var(--warn)); }
        .limit-bar-fill.high { background: linear-gradient(90deg, var(--accent-soft), var(--accent-mid)); }

        .limit-card-footer {
          display: flex; justify-content: space-between;
          font-size: 11px; color: var(--text-muted); font-family: monospace;
        }
      `} />
    </div>
  );
}