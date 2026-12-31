import { createContext, useContext, useState, useEffect, useLayoutEffect } from "react";
import { ATMOSPHERES, DEFAULT_LOOK, lookOf, sceneOf, widthKey } from "./looks";

const AppearanceContext = createContext(null);

const DEFAULTS = {
  look: DEFAULT_LOOK,        // which aesthetic, see looks.js
  smokeIntensity: 0.35,      // 0 (off) to 1 (dramatic) — maps to blob opacity/scale
  fontSize: "medium",        // "small" | "medium" | "large"
  messageSpacing: "comfortable", // "compact" | "comfortable"
  grainEnabled: true,
  glowIntensity: 0.5,        // 0 (flat) to 1 (very glowy) — maps to box-shadow strength
  wallOpacity: 0.5,          // UP-1a: armour-plate wall behind the app, 0 (hidden) to 1 (strong)
  panelSolidity: 0.78,       // UP-1a: how solid the AI message panel is, 0.4 (see-through) to 1 (solid)
  scene: "season",           // KashirAX: "season" | "dal" | "pampore", see looks.js
  letterWidth: "narrow",     // KashirAX has its own reading width, so the valley beside the letter shows at first
  answerRecord: "shown",     // NeoXA: the column on the right (answer record, access record), "shown" | "hidden"
  neoMenu: "wide",           // NeoXA: the menu on the left, "wide" | "icons"
  neoTone: "dark",           // NeoXA: "dark" | "light"
  readingWidth: "wide",      // UP-1a: "wide" (today) | "narrow" (a centred reading column on big screens)
};

const clamp = (v, lo, hi, d) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

const STORAGE_KEY = "mychat4_appearance";

export function AppearanceProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...DEFAULTS, ...JSON.parse(saved) } : DEFAULTS;
    } catch {
      return DEFAULTS;
    }
  });

  // Persist to localStorage whenever settings change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // localStorage unavailable (private browsing etc.) — fine, just won't persist
    }
  }, [settings]);

  // Apply everything as CSS custom properties on the root element so
  // every component's existing CSS can react instantly, no re-render
  // gymnastics needed. Before anything is painted, and before the graph reads its colours.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const look = lookOf(settings.look);
    root.dataset.look = look;
    root.dataset.tone = look === "neoxa" && settings.neoTone === "light" ? "light" : "";
    root.dataset.scene = sceneOf(settings.scene);

    root.style.setProperty("--smoke-intensity", settings.smokeIntensity);
    root.style.setProperty("--glow-intensity", settings.glowIntensity);
    root.style.setProperty("--grain-opacity", settings.grainEnabled ? "0.025" : "0");
    root.style.setProperty("--wall-opacity", clamp(settings.wallOpacity, 0, 1, DEFAULTS.wallOpacity));
    // UX step 1: text always sits on a nearly solid card. The slider (0.4 to 1) now moves between 88% and 100%.
    const solidity = clamp(settings.panelSolidity, 0.4, 1, DEFAULTS.panelSolidity);
    root.style.setProperty("--glass-ai", `rgb(var(--card-rgb) / ${(0.88 + ((solidity - 0.4) / 0.6) * 0.12).toFixed(3)})`);
    root.dataset.reading = settings[widthKey(look)] === "narrow" ? "narrow" : "wide";

    const fontSizeMap = { small: "14px", medium: "15px", large: "16.5px" };
    root.style.setProperty("--chat-font-size", fontSizeMap[settings.fontSize]);

    const spacingMap = { compact: "12px", comfortable: "20px" };
    root.style.setProperty("--message-gap", spacingMap[settings.messageSpacing]);

    const bubblePaddingMap = { compact: "10px 14px", comfortable: "14px 18px" };
    root.style.setProperty("--bubble-padding", bubblePaddingMap[settings.messageSpacing]);
  }, [settings]);

  function updateSetting(key, value) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function resetToDefaults() {
    setSettings((prev) => ({ ...DEFAULTS, look: prev.look }));
  }

  function applyAtmosphere(id) {
    const a = ATMOSPHERES.find((x) => x.id === id);
    if (a) setSettings((prev) => ({ ...prev, ...a.values }));
  }

  return (
    <AppearanceContext.Provider value={{ settings, updateSetting, resetToDefaults, applyAtmosphere }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance() {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error("useAppearance must be used within AppearanceProvider");
  return ctx;
}