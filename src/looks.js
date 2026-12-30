// The aesthetics of IsahiriAI. AppearanceContext puts the chosen id on <html data-look="...">; styles/tokens.css holds
// each one's colours and fonts, and styles/<id>.css its layout. An aesthetic can be picked once `ready` is true.
export const LOOKS = [
  { id: "redrosex", label: "RedroseX", desc: "The armour wall and red smoke. One column, nothing in the way.", ready: true },
  { id: "kashirax", label: "KashirAX", desc: "Dal Lake, the mountains above it and Pampore\u2019s saffron. A letter on the left, the valley beside it.", ready: true, light: true },
  { id: "neoxa", label: "NeoXA", desc: "A quiet skyline at dawn, dark or light, for long work days. Tabs, a record beside every answer, and Ctrl K to go anywhere.", ready: true },
  { id: "acentxe", label: "AcentXE", desc: "For studying and explaining. Numbered questions, and every answer as tiles that show what is known about it.", ready: true, light: true },
];
export const DEFAULT_LOOK = "redrosex";
export const isLightLook = () => document.documentElement.dataset.tone === "light" || !!LOOKS.find((l) => l.id === document.documentElement.dataset.look)?.light;

// The value of a colour name from tokens.css, for what CSS can't reach: Pixi (the graph) and downloaded pictures.
export const colorValue = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
// "var(--graph-node)" or "--graph-node" as 0xRRGGBB
export const colorNumber = (name) => {
  const hex = colorValue(name.replace(/^var\(|\)$/g, "")).slice(1);
  return parseInt(hex.length === 3 ? hex.replace(/./g, "$&$&") : hex, 16); // the build writes #ffffff as #fff
};

// KashirAX: what you see outside. By the season = Pampore while the saffron is in flower, Dal Lake the rest of the year.
export const SCENES = [
  { id: "season", label: "By the season", desc: "Saffron from late October to mid-November, Dal the rest of the year" },
  { id: "dal", label: "Dal Lake", desc: "Mustard, shikaras and houseboats" },
  { id: "pampore", label: "Pampore", desc: "Saffron fields in flower" },
];
export function sceneOf(choice, today = new Date()) {
  if (choice === "dal" || choice === "pampore") return choice;
  const day = (today.getMonth() + 1) * 100 + today.getDate();
  return day >= 1020 && day <= 1115 ? "pampore" : "dal";
}

export const lookOf = (id) => (LOOKS.some((l) => l.id === id && l.ready) ? id : DEFAULT_LOOK);

// How strong the background is. One tap sets these keys; text size, spacing and reading width stay as they are.
// Balanced is the default.
export const ATMOSPHERES = [
  { id: "calm", label: "Calm", desc: "Almost still, a faint background.",
    values: { smokeIntensity: 0.1, glowIntensity: 0.2, grainEnabled: false, wallOpacity: 0.2, panelSolidity: 0.96 } },
  { id: "balanced", label: "Balanced", desc: "The background is clear, but stays behind the text.",
    values: { smokeIntensity: 0.35, glowIntensity: 0.5, grainEnabled: true, wallOpacity: 0.5, panelSolidity: 0.78 } },
  { id: "vivid", label: "Vivid", desc: "Everything turned up.",
    values: { smokeIntensity: 0.85, glowIntensity: 0.9, grainEnabled: true, wallOpacity: 0.75, panelSolidity: 0.62 } },
];

// The atmosphere whose values all match the current settings, or null (the person's own mix).
export function matchAtmosphere(settings) {
  const near = (a, b) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 0.001 : a === b);
  return ATMOSPHERES.find((a) => Object.entries(a.values).every(([k, v]) => near(settings[k], v)))?.id || null;
}

// Which setting holds the reading width of this aesthetic
export const widthKey = (look) => (look === "kashirax" ? "letterWidth" : "readingWidth");
