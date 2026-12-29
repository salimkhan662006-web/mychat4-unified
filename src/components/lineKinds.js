import { colorNumber } from "../looks";

// AI lines (kind "a") come in three types, told apart by the label the scan writes:
//   "imports ..."               -> import   (strongest evidence)
//   "mentions the file name"    -> mention
//   "shares: name, name"        -> shared   (weakest evidence)
// ONE place for their colours. The list, the graph and the phone map all read from here,
// and the values are in styles/tokens.css, one set for each aesthetic.
export const AI_TYPE_COLORS = {
  import: "var(--ai-import)",   // red
  mention: "var(--ai-mention)", // amber
  shared: "var(--ai-shared)",   // dim mauve
};

export const AI_TYPE_NAMES = {
  import: "imports",
  mention: "mentions the file name",
  shared: "shares names",
};

export function aiLinkType(label) {
  const l = String(label || "").toLowerCase();
  if (l.startsWith("imports")) return "import";
  if (l.startsWith("mentions")) return "mention";
  return "shared";
}

// Pixi wants colours as numbers (0xRRGGBB).
export function aiColorNumber(type) {
  return colorNumber(AI_TYPE_COLORS[type] || AI_TYPE_COLORS.shared);
}