import { colorNumber } from "../looks";

// Pattern groups (P-Groups) in the UI. ONE place for their colours and wording.
// The list (BoxLines), the graph hulls and the phone chips all read from here.
// Colours are cool on purpose, so they never get mixed up with the red/amber/mauve AI-line colours.
export const GROUP_COLORS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--group-${n})`); // values: styles/tokens.css

export const PATTERN_KINDS = [
  { id: "prefix", label: "Names that start with…", placeholder: "Word, like box" },
  { id: "extension", label: "Same extension…", placeholder: "Extension, like .jsx" },
  { id: "tests", label: "Test files", placeholder: "" },
];

// The same group always gets the same colour (it comes from the group's id).
export function groupColor(id) {
  let h = 0;
  const s = String(id || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return GROUP_COLORS[h % GROUP_COLORS.length];
}

// Pixi wants colours as numbers (0xRRGGBB).
export function groupColorNumber(id) {
  return colorNumber(groupColor(id));
}

// Plain-words description of what a group matches.
export function patternText(g) {
  if (!g) return "";
  if (g.kind === "f") return g.status === "proposed" ? "proposed by the AI" : "hand-picked";
  if (g.pattern_type === "tests") return "test files";
  if (g.pattern_type === "prefix") return `names start with "${g.pattern_value}"`;
  if (g.pattern_type === "extension") return `${g.pattern_value} files`;
  return "";
}