// UP-1a: Appearance presets, kept apart from AppearanceContext.jsx so that file only exports components.
// UP-1a: one-tap looks. Each preset sets only these keys; text size and spacing stay yours.
// Ember is exactly today's look and the default.
export const PRESETS = [
  { id: "ember", label: "Ember", desc: "The classic look: soft smoke and a clear wall.",
    values: { smokeIntensity: 0.35, glowIntensity: 0.5, grainEnabled: true, wallOpacity: 0.5, panelSolidity: 0.78, readingWidth: "wide" } },
  { id: "obsidian", label: "Obsidian", desc: "Still and dark. No smoke, a faint wall, solid panels.",
    values: { smokeIntensity: 0, glowIntensity: 0.2, grainEnabled: false, wallOpacity: 0.12, panelSolidity: 0.96, readingWidth: "wide" } },
  { id: "focus", label: "Focus", desc: "Calm and readable, with a narrower reading column.",
    values: { smokeIntensity: 0.1, glowIntensity: 0.3, grainEnabled: false, wallOpacity: 0.2, panelSolidity: 0.92, readingWidth: "narrow" } },
  { id: "inferno", label: "Inferno", desc: "Everything turned up: heavy smoke, strong glow.",
    values: { smokeIntensity: 0.85, glowIntensity: 0.9, grainEnabled: true, wallOpacity: 0.75, panelSolidity: 0.62, readingWidth: "wide" } },
  { id: "midnight", label: "Midnight", desc: "Dim and low-glow, for late nights.",
    values: { smokeIntensity: 0.18, glowIntensity: 0.25, grainEnabled: true, wallOpacity: 0.28, panelSolidity: 0.9, readingWidth: "wide" } },
];

// The preset whose values all match the current settings, or null ("Custom").
export function matchPreset(settings) {
  const near = (a, b) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 0.001 : a === b);
  const hit = PRESETS.find((p) => Object.entries(p.values).every(([k, v]) => near(settings[k], v)));
  return hit ? hit.id : null;
}
