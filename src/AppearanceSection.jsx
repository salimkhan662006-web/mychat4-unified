import { useAppearance } from "./AppearanceContext";
import { ATMOSPHERES, LOOKS, SCENES, lookOf, matchAtmosphere, widthKey } from "./looks";
import PageStyle from "./components/PageStyle";
import { ChoicePicture } from "./components/AcentParts";
import { press } from "./press";

const FONT_SIZES = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
];

const WIDTH_OPTIONS = [
  { id: "wide", label: "Wide" },
  { id: "narrow", label: "Narrow" },
];

const SPACING_OPTIONS = [
  { id: "compact", label: "Compact" },
  { id: "comfortable", label: "Comfortable" },
];

export default function AppearanceSection() {
  const { settings, updateSetting, resetToDefaults, applyAtmosphere } = useAppearance();
  const look = lookOf(settings.look);
  const kashir = look === "kashirax";
  const neo = look === "neoxa";
  const acent = look === "acentxe"; // every choice shows what it does
  const width = widthKey(look);
  const active = matchAtmosphere(settings);

  return (
    <div className="settings-body">
      <div className="app-section">
        <div className="app-section-title">Aesthetic</div>
        <div className="app-section-desc">Each one has its own background and its own way of working. Your chats, files and settings stay the same.</div>
        <div className="look-grid">
          {LOOKS.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`look-card ${look === l.id ? "active" : ""}`}
              aria-pressed={look === l.id}
              disabled={!l.ready}
              onClick={() => updateSetting("look", l.id)}
            >
              <span className={`look-picture look-${l.id}`} aria-hidden="true" />
              <span className="look-name">{l.label}{!l.ready && <span className="look-soon">Not ready yet</span>}</span>
              <span className="look-desc">{l.desc}</span>
            </button>
          ))}
        </div>
      </div>

      {kashir && (
        <div className="app-section">
          <div className="app-section-title">What you see outside</div>
          <div className="scene-grid">
            {SCENES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`look-card ${settings.scene === c.id ? "active" : ""}`}
                aria-pressed={settings.scene === c.id}
                onClick={() => updateSetting("scene", c.id)}
              >
                <span className={`look-picture scene-${c.id}`} aria-hidden="true" />
                <span className="look-name">{c.label}</span>
                <span className="look-desc">{c.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {neo && (
        <div className="app-section app-choice">
          <div className="app-section-title">Dark or light</div>
          <div className="app-section-desc">Dark for the evening, light for a bright room.</div>
          <div className="app-option-row">
            {["dark", "light"].map((v) => (
              <div key={v} className={`app-option-btn ${settings.neoTone === v ? "active" : ""}`} {...press(() => updateSetting("neoTone", v))} aria-pressed={settings.neoTone === v}>
                {v === "dark" ? "Dark" : "Light"}
              </div>
            ))}
          </div>
        </div>
      )}

      {!kashir && (
      <div className={`app-section ${neo ? "app-choice" : ""}`}>
        <div className="app-section-header">
          <div className="app-section-title">{acent ? "Background" : "Atmosphere"}</div>
          {!active && <div className="app-section-value">Your own mix</div>}
        </div>
        <div className="app-section-desc">
          {active ? ATMOSPHERES.find((a) => a.id === active).desc : look !== "redrosex" ? "Pick one of these." : "You changed the sliders under Fine-tune. Pick one of these to go back to a ready mix."}
        </div>
        <div className="app-option-row">
          {ATMOSPHERES.map((a) => (
            <div key={a.id} className={`app-option-btn ${active === a.id ? "active" : ""}`} {...press(() => applyAtmosphere(a.id))} aria-pressed={active === a.id}>
              {acent && <ChoicePicture id={a.id} />}{a.label}
            </div>
          ))}
        </div>
      </div>
      )}

      <div className="app-section app-choice">
        <div className="app-section-title">Chat text size</div>
        <div className="app-section-desc">Applies to all messages in the conversation.</div>
        <div className="app-option-row">
          {FONT_SIZES.map((opt) => (
            <div
              key={opt.id}
              className={`app-option-btn ${settings.fontSize === opt.id ? "active" : ""}`}
              {...press(() => updateSetting("fontSize", opt.id))}
              aria-pressed={settings.fontSize === opt.id}
            >
              {acent && <ChoicePicture id={opt.id} />}{opt.label}
            </div>
          ))}
        </div>
      </div>

      <div className="app-section app-choice">
        <div className="app-section-title">Message spacing</div>
        <div className="app-section-desc">How much room messages take up and the gap between them.</div>
        <div className="app-option-row">
          {SPACING_OPTIONS.map((opt) => (
            <div
              key={opt.id}
              className={`app-option-btn ${settings.messageSpacing === opt.id ? "active" : ""}`}
              {...press(() => updateSetting("messageSpacing", opt.id))}
              aria-pressed={settings.messageSpacing === opt.id}
            >
              {acent && <ChoicePicture id={opt.id} />}{opt.label}
            </div>
          ))}
        </div>
      </div>

      <div className="app-section app-choice">
        <div className="app-section-title">Reading width</div>
        <div className="app-section-desc">Narrow keeps the conversation in a centred column on large screens. Phones are not affected.</div>
        <div className="app-option-row">
          {WIDTH_OPTIONS.map((opt) => (
            <div
              key={opt.id}
              className={`app-option-btn ${settings[width] === opt.id ? "active" : ""}`}
              {...press(() => updateSetting(width, opt.id))}
              aria-pressed={settings[width] === opt.id}
            >
              {acent && <ChoicePicture id={opt.id} />}{opt.label}
            </div>
          ))}
        </div>
      </div>

      {neo && (
        <div className="app-section app-choice app-wide-only">
          <div className="app-section-title">Right sidebar</div>
          <div className="app-section-desc">The answer record beside a chat, the access record beside a workforce.</div>
          <div className="app-option-row">
            {["shown", "hidden"].map((v) => (
              <div
                key={v}
                className={`app-option-btn ${settings.answerRecord === v ? "active" : ""}`}
                {...press(() => updateSetting("answerRecord", v))}
                aria-pressed={settings.answerRecord === v}
              >
                {v === "shown" ? "Shown" : "Hidden"}
              </div>
            ))}
          </div>
        </div>
      )}

      {!kashir && !neo && !acent && (
      <details className="fine-tune">
        <summary>Fine-tune the background</summary>
      <div className="app-section">
        <div className="app-section-header">
          <div className="app-section-title">Smoke animation intensity</div>
          <div className="app-section-value">{Math.round(settings.smokeIntensity * 100)}%</div>
        </div>
        <div className="app-section-desc">
          Controls the glowing red smoke in the background — from off to dramatic.
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.smokeIntensity}
          onChange={(e) => updateSetting("smokeIntensity", parseFloat(e.target.value))}
          className="app-slider"
        />
        <div className="app-slider-labels">
          <span>Off</span>
          <span>Subtle</span>
          <span>Dramatic</span>
        </div>
      </div>

      <div className="app-section">
        <div className="app-section-header">
          <div className="app-section-title">Accent glow intensity</div>
          <div className="app-section-value">{Math.round(settings.glowIntensity * 100)}%</div>
        </div>
        <div className="app-section-desc">
          How strong the red glow effects are on buttons, avatars, and the input bar.
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.glowIntensity}
          onChange={(e) => updateSetting("glowIntensity", parseFloat(e.target.value))}
          className="app-slider"
        />
        <div className="app-slider-labels">
          <span>Flat</span>
          <span>Balanced</span>
          <span>Intense</span>
        </div>
      </div>

      <div className="app-section">
        <div className="app-section-header">
          <div className="app-section-title">Wall pattern strength</div>
          <div className="app-section-value">{Math.round(settings.wallOpacity * 100)}%</div>
        </div>
        <div className="app-section-desc">
          How visible the armour-plate wall behind the chat is.
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.wallOpacity}
          onChange={(e) => updateSetting("wallOpacity", parseFloat(e.target.value))}
          className="app-slider"
          aria-label="Wall pattern strength"
        />
        <div className="app-slider-labels">
          <span>Hidden</span>
          <span>Soft</span>
          <span>Strong</span>
        </div>
      </div>

      <div className="app-section">
        <div className="app-section-header">
          <div className="app-section-title">Message panel solidity</div>
          <div className="app-section-value">{Math.round(88 + ((settings.panelSolidity - 0.4) / 0.6) * 12)}%</div>
        </div>
        <div className="app-section-desc">
          How much of the smoke and wall shows through replies, cards and the message bar. Text stays readable at every setting.
        </div>
        <input
          type="range"
          min="0.4"
          max="1"
          step="0.02"
          value={settings.panelSolidity}
          onChange={(e) => updateSetting("panelSolidity", parseFloat(e.target.value))}
          className="app-slider"
          aria-label="Message panel solidity"
        />
        <div className="app-slider-labels">
          <span>A hint of the wall</span>
          <span>Solid</span>
        </div>
      </div>

      <div className="app-section">
        <div className="app-toggle-row">
          <div>
            <div className="app-section-title" style={{ marginBottom: 4 }}>Background grain texture</div>
            <div className="app-section-desc" style={{ marginBottom: 0 }}>
              A subtle film-grain layer over the background for texture.
            </div>
          </div>
          <div
            className={`app-toggle ${settings.grainEnabled ? "on" : ""}`}
            {...press(() => updateSetting("grainEnabled", !settings.grainEnabled))}
            role="switch"
            aria-checked={settings.grainEnabled}
            aria-label="Background grain texture"
          >
            <div className="app-toggle-knob"></div>
          </div>
        </div>
      </div>
      </details>
      )}

      {acent && (
        <div className="app-section ax-preview">
          <div className="app-section-title">Preview</div>
          <div className="msg-row user"><div className="msg-bubble">How do I start with Python?</div></div>
          <div className="msg-row ai"><div className="msg-bubble"><ol className="md-list"><li>Install Python from python.org</li><li>Write a script of one line</li><li>Run it, then follow a short course</li></ol></div></div>
          <div className="app-section-desc">Changes show at once and are kept on this device.</div>
        </div>
      )}

      <div className="app-reset-row" {...press(resetToDefaults)}>
        Reset to defaults
      </div>

      <PageStyle css={`
        .app-section { margin-bottom: 28px; }

        .app-section-header {
          display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;
        }

        .app-section-title { font-size: 13px; font-weight: 600; color: var(--text); }

        .app-section-value {
          font-family: var(--font-display); font-size: 12px; color: var(--accent-ink);
          background: rgb(var(--accent-rgb) / 0.1); padding: 2px 8px; border-radius: 6px;
        }

        .app-section-desc { font-size: 11.5px; color: var(--text-muted); margin: 4px 0 12px; line-height: 1.5; }

        .app-slider {
          width: 100%; height: 5px; border-radius: 4px; appearance: none;
          background: linear-gradient(90deg, var(--accent-deep), var(--accent));
          outline: none; cursor: pointer;
        }

        .app-slider::-webkit-slider-thumb {
          appearance: none; width: 16px; height: 16px; border-radius: 50%;
          background: var(--white); box-shadow: 0 0 8px rgb(var(--accent-rgb) / 0.6);
          cursor: pointer; border: 2px solid var(--accent);
        }

        .app-slider-labels {
          display: flex; justify-content: space-between; font-size: 10px;
          color: var(--text-muted); margin-top: 6px;
        }

        .app-option-row { display: flex; gap: 8px; }

        .app-option-btn {
          flex: 1; text-align: center; padding: 10px; border-radius: 10px;
          background: rgb(var(--tint-rgb) / 0.02); border: 1px solid rgb(var(--accent-rgb) / 0.15);
          color: var(--text-muted); font-size: 12.5px; cursor: pointer; transition: all 0.2s;
        }

        .app-option-btn.active {
          background: rgb(var(--accent-rgb) / 0.16); border-color: var(--accent); color: var(--accent-ink);
        }

        .app-toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }

        .app-toggle {
          width: 42px; height: 24px; border-radius: 20px; flex-shrink: 0;
          background: rgb(var(--tint-rgb) / 0.08); border: 1px solid rgb(var(--accent-rgb) / 0.2);
          position: relative; cursor: pointer; transition: background 0.2s;
        }

        .app-toggle.on { background: var(--accent); border-color: transparent; }

        .app-toggle-knob {
          width: 18px; height: 18px; border-radius: 50%; background: var(--white);
          position: absolute; top: 2px; left: 2px; transition: left 0.2s;
          box-shadow: 0 1px 3px rgb(var(--shade-rgb) / 0.4);
        }

        .app-toggle.on .app-toggle-knob { left: 21px; }

        .app-reset-row {
          text-align: center; font-size: 12px; color: var(--text-muted); cursor: pointer;
          padding: 10px; border-top: 1px solid rgb(var(--accent-rgb) / 0.1); margin-top: 8px;
        }

        .app-reset-row:hover { color: var(--accent-ink); }

        .look-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(200px, 44%), 1fr)); gap: 10px; }
        .look-card {
          display: flex; flex-direction: column; gap: 4px; padding: 10px; border-radius: 12px; text-align: left; font: inherit; cursor: pointer;
          background: rgb(var(--tint-rgb) / 0.02); border: 1px solid var(--line); color: var(--text-muted); transition: border-color 0.2s;
        }
        .look-card:hover:not(:disabled) { border-color: rgb(var(--accent-rgb) / 0.5); }
        .look-card.active { border-color: var(--accent); background: rgb(var(--accent-rgb) / 0.12); }
        .look-card:disabled { cursor: default; }
        .look-card:disabled .look-picture { opacity: 0.55; }
        .look-picture { height: 74px; border-radius: 8px; margin-bottom: 4px; }
        .look-name { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13.5px; font-weight: 600; color: var(--text); }
        .look-soon { font-size: 11px; font-weight: 500; color: var(--text-muted); }
        .look-desc { font-size: 12px; line-height: 1.45; }
        /* small pictures of the four; their colours are their own, whichever one is on */
        .look-redrosex { background: url("/scale-wall.svg") center / 32px 48px, radial-gradient(circle at 80% 20%, #7a1515, #0a0304 70%); }
        .look-kashirax { background: url("/kashirax/dal.svg") 80% 70% / cover; }
        .look-neoxa { background: url("/neoxa/skyline.webp") 50% 70% / cover; }
        .look-acentxe { background: url("/acentxe/chart.svg") 100% 0 / cover; }

        .scene-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 10px; }
        .scene-dal { background: url("/kashirax/dal.svg") 85% 75% / cover; }
        .scene-pampore { background: url("/kashirax/pampore.svg") 50% 85% / cover; }
        .scene-season { background: url("/kashirax/dal.svg") 0 60% / auto 130% no-repeat, url("/kashirax/pampore.svg") 50% 85% / cover; }

        .fine-tune { border-top: 1px solid var(--line); padding: 14px 0; }
        .fine-tune summary { cursor: pointer; font-size: 13px; font-weight: 600; color: var(--text); min-height: 32px; }
        .fine-tune[open] summary { margin-bottom: 16px; }
      `} />
    </div>
  );
}
