// Image Meter (SU-3): the ONE place for the order and wording the panel and the card share.
// Tiers, prices, sizes and limits themselves come from the server (GET /images/status).
export const TIER_ORDER = ["E", "D", "C", "B", "A"];
export const RATIO_ORDER = ["1:1", "4:3", "3:4", "3:2", "2:3", "16:9", "9:16"];
export const MODEL_LABEL = { klein: "Klein", flex: "Flex" };

// 0.014 -> "1.4¢", 0.06 -> "6¢", 0.12 -> "$0.12"
export function usd(n) {
  const v = Number(n) || 0;
  if (v < 0.1) return `${(v * 100).toFixed(1).replace(/\.0$/, "")}¢`;
  return `$${v.toFixed(2)}`;
}
