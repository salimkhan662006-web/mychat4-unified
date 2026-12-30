// "Show the thinking": what a model wrote before its answer. The texts live only in App's state, beside the messages and
// never inside them, so no way of saving a chat (server, vault, .mchat file) can take one along.

// The levels the picker offers. With the thinking shown, Auto asks the models that can show it first, so only theirs count.
export function levelsOf(model, shows) {
  const all = Array.isArray(model?.thinking) && model.thinking.length ? model.thinking : ["low"];
  return shows && model?.id === "auto" && model.shown_levels?.length ? model.shown_levels : all;
}

// An older server says nothing about it: then there is no switch.
export const canSwitch = (models) => (models || []).some((m) => m.shown_levels?.length);

// Drops the texts of messages that are no longer on the screen (another chat, a deleted one, a locked vault).
export function keepThoughts(thoughts, messages) {
  const here = new Set();
  const walk = (m) => { here.add(String(m.id)); m.older?.forEach((version) => version.forEach(walk)); };
  messages.forEach(walk);
  const left = Object.entries(thoughts).filter(([id]) => here.has(id));
  return left.length === Object.keys(thoughts).length ? thoughts : Object.fromEntries(left);
}

const KEY = "mychat4_show_thinking";
export function readShow() {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function saveShow(on) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* storage unavailable: it lasts for this visit */ }
}
