import { useAppearance } from "./AppearanceContext";
import { PRESETS, matchPreset } from "./appearancePresets";
import PageStyle from "./components/PageStyle";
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
  const { settings, updateSetting, resetToDefaults, applyPreset } = useAppearance();
  const active = matchPreset(settings);

  return (
    <div className="settings-body">
      <div className="app-section">
        <div className="app-section-header">
          <div className="app-section-title">Look</div>
          <div className="app-section-value">{active ? PRESETS.find((p) => p.id === active).label : "Custom"}</div>
        </div>
        <div className="app-section-desc">
          One tap sets the smoke, glow, grain, wall, panels and reading width. Text size and spacing stay as you set them. Move any slider below to make your own mix.
        </div>
        <div className="app-preset-grid">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`app-preset ${active === p.id ? "active" : ""}`}
              aria-pressed={active === p.id}
              onClick={() => applyPreset(p.id)}
            >
              <span className={`app-preset-swatch sw-${p.id}`} aria-hidden="true" />
              <span className="app-preset-name">{p.label}</span>
              <span className="app-preset-desc">{p.desc}</span>
            </button>
          ))}
        </div>
      </div>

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
              {opt.label}
            </div>
          ))}
        </div>
      </div>

      <div className="app-section">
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
              {opt.label}
            </div>
          ))}
        </div>
      </div>

      <div className="app-section">
        <div className="app-section-title">Reading width</div>
        <div className="app-section-desc">Narrow keeps the conversation in a centred column on large screens. Phones are not affected.</div>
        <div className="app-option-row">
          {WIDTH_OPTIONS.map((opt) => (
            <div
              key={opt.id}
              className={`app-option-btn ${settings.readingWidth === opt.id ? "active" : ""}`}
              {...press(() => updateSetting("readingWidth", opt.id))}
              aria-pressed={settings.readingWidth === opt.id}
            >
              {opt.label}
            </div>
          ))}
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

      <div className="app-reset-row" {...press(resetToDefaults)}>
        Reset to defaults (Ember)
      </div>

      <PageStyle css={`
        .app-section { margin-bottom: 28px; }

        .app-section-header {
          display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;
        }

        .app-section-title { font-size: 13px; font-weight: 600; color: #F2E0DC; }

        .app-section-value {
          font-family: 'Space Grotesk', monospace; font-size: 12px; color: #FF9E9E;
          background: rgba(255,46,46,0.1); padding: 2px 8px; border-radius: 6px;
        }

        .app-section-desc { font-size: 11.5px; color: #A89590; margin: 4px 0 12px; line-height: 1.5; }

        .app-slider {
          width: 100%; height: 5px; border-radius: 4px; appearance: none;
          background: linear-gradient(90deg, #8B1A1A, #FF2E2E);
          outline: none; cursor: pointer;
        }

        .app-slider::-webkit-slider-thumb {
          appearance: none; width: 16px; height: 16px; border-radius: 50%;
          background: #fff; box-shadow: 0 0 8px rgba(255,46,46,0.6);
          cursor: pointer; border: 2px solid #FF2E2E;
        }

        .app-slider-labels {
          display: flex; justify-content: space-between; font-size: 10px;
          color: #A08D88; margin-top: 6px;
        }

        .app-option-row { display: flex; gap: 8px; }

        .app-option-btn {
          flex: 1; text-align: center; padding: 10px; border-radius: 10px;
          background: rgba(255,255,255,0.02); border: 1px solid rgba(255,46,46,0.15);
          color: #B09E99; font-size: 12.5px; cursor: pointer; transition: all 0.2s;
        }

        .app-option-btn.active {
          background: rgba(255,46,46,0.16); border-color: #FF2E2E; color: #FFB3B0;
        }

        .app-toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }

        .app-toggle {
          width: 42px; height: 24px; border-radius: 20px; flex-shrink: 0;
          background: rgba(255,255,255,0.08); border: 1px solid rgba(255,46,46,0.2);
          position: relative; cursor: pointer; transition: background 0.2s;
        }

        .app-toggle.on { background: linear-gradient(135deg, #FF2E2E, #8B1A1A); border-color: transparent; }

        .app-toggle-knob {
          width: 18px; height: 18px; border-radius: 50%; background: #fff;
          position: absolute; top: 2px; left: 2px; transition: left 0.2s;
          box-shadow: 0 1px 3px rgba(0,0,0,0.4);
        }

        .app-toggle.on .app-toggle-knob { left: 21px; }

        .app-reset-row {
          text-align: center; font-size: 12px; color: #A89590; cursor: pointer;
          padding: 10px; border-top: 1px solid rgba(255,46,46,0.1); margin-top: 8px;
        }

        .app-reset-row:hover { color: #FF9E9E; }

        .app-preset-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; }

        .app-preset {
          display: flex; flex-direction: column; align-items: flex-start; gap: 4px; text-align: left;
          padding: 10px; border-radius: 10px; cursor: pointer; font: inherit; transition: all 0.2s;
          background: rgba(255,255,255,0.02); border: 1px solid rgba(255,46,46,0.15); color: #B09E99;
        }
        .app-preset:hover { border-color: rgba(255,46,46,0.4); }
        .app-preset.active { background: rgba(255,46,46,0.16); border-color: #FF2E2E; color: #FFB3B0; }
        .app-preset-name { font-size: 12.5px; font-weight: 600; color: #F2E0DC; }
        .app-preset-desc { font-size: 10.5px; line-height: 1.4; color: #A89590; }

        .app-preset-swatch { width: 100%; height: 26px; border-radius: 6px; border: 1px solid rgba(255,46,46,0.12); }
        .sw-ember    { background: radial-gradient(circle at 30% 70%, rgba(255,46,46,0.45), transparent 60%), #120607; }
        .sw-obsidian { background: #070405; }
        .sw-focus    { background: linear-gradient(90deg, #0a0506 25%, #1a0c0d 25% 75%, #0a0506 75%); }
        .sw-inferno  { background: radial-gradient(circle at 30% 70%, rgba(255,60,40,0.85), transparent 65%), radial-gradient(circle at 80% 20%, rgba(255,46,46,0.5), transparent 55%), #1a0505; }
        .sw-midnight { background: radial-gradient(circle at 70% 30%, rgba(160,40,50,0.25), transparent 60%), #05030a; }
      `} />
    </div>
  );
}