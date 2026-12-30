// Exodus step 3: the words of a suggested change, for the chat and for the card.
import { baseName } from "./repoPick";

export const countFiles = (n) => `${n} file${n === 1 ? "" : "s"}`;
export const countLines = (n) => `${n} line${n === 1 ? "" : "s"}`;

// "1 line changed", "4 lines added, 1 taken out"
export function sizeOf(item) {
  if (item.sha === null) return `new file, ${countLines(item.added)}`;
  if (item.added === item.removed) return `${countLines(item.added)} changed`;
  return [item.added && `${countLines(item.added)} added`, item.removed && `${item.removed} taken out`].filter(Boolean).join(", ");
}

export const pullUrl = (sent) => `https://github.com/${sent.full_name}/pull/${sent.number}`;

// What a saved message may say about a sent change; anything else is ignored.
export function sentFrom(raw) {
  if (!raw || !/^[\w.-]{1,100}\/[\w.-]{1,100}$/.test(raw.full_name) || !Number.isInteger(raw.number) || raw.number < 1) return null;
  return { full_name: raw.full_name, number: raw.number, files: Number.isInteger(raw.files) ? raw.files : 1 };
}

const listed = (paths) => paths.map((p) => `\`${baseName(p)}\``).join(", ");
const missing = (failed) => (failed.length ? `\n\nNot changed:\n${failed.map((f) => `- \`${f.path}\`: ${f.reason}`).join("\n")}` : "");

// The chat's answer once the person has decided. It is saved with the chat, so the AI knows later what happened.
export function changeAnswer({ outcome, items = [], failed = [], sent }) {
  const notes = items.map((i) => (items.length > 1 ? `**${baseName(i.path)}:** ${i.note}` : i.note)).filter(Boolean).join("\n\n");
  if (outcome === "sent") {
    return `${notes}\n\nYou approved the change to ${listed(items.map((i) => i.path))}. It waits on GitHub as pull request ${sent.number}. Your main branch has not changed: you merge it there, or close it.${missing(failed)}`.trim();
  }
  if (outcome === "denied") return `I suggested a change to ${listed(items.map((i) => i.path))}, and you said no. Nothing was sent to GitHub.`;
  return `I could not write this change, so nothing was sent to GitHub.${missing(failed)}`;
}
