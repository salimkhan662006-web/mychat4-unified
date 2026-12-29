// Exodus: finds every line of a document that holds a key or password, and hides those lines, on this device.
// Used for a file that is attached to a chat. Workforce files are checked by the server (exodus_rules.py).
import { findSecret } from "./secretCheck";

export const HIDDEN_LINE = "[line hidden by Exodus]";
const MAX_ROUNDS = 20;

const hiddenForm = (line) => line.slice(0, line.length - line.trimStart().length) + HIDDEN_LINE;

// { flags: [{ line, label }], text: the text with those lines hidden, canHide }. canHide is false when most of the
// text would be gone, or when something is still found afterwards.
export function hideSecrets(text) {
  const all = String(text || "");
  if (!findSecret(all)) return { flags: [], text: all, canHide: true };
  const lines = all.split("\n");
  const flags = new Map();
  const hide = (from, to, label) => {
    for (let i = from; i <= to && i < lines.length; i++) {
      if (!flags.has(i + 1)) flags.set(i + 1, label);
      lines[i] = hiddenForm(lines[i]);
    }
  };
  for (let i = 0; i < lines.length; i++) {
    if (/-----BEGIN (?:[A-Z]+ )*PRIVATE KEY/.test(lines[i])) {
      // the key itself is in the lines that follow
      let end = i;
      while (end < lines.length - 1 && !/-----END /.test(lines[end])) end++;
      hide(i, end, "a private key");
      i = end;
      continue;
    }
    const found = findSecret(lines[i]);
    if (found) hide(i, i, found.label);
  }
  // a name on one line and its value on the next
  let left = findSecret(lines.join("\n"));
  for (let round = 0; left && round < MAX_ROUNDS; round++) {
    hide(left.line - 1, left.lastLine - 1, left.label);
    left = findSecret(lines.join("\n"));
  }
  const filled = all.split("\n").filter((l) => l.trim()).length;
  return {
    flags: [...flags].sort((a, b) => a[0] - b[0]).map(([line, label]) => ({ line, label })),
    text: lines.join("\n"),
    canHide: !left && flags.size * 2 <= filled,
  };
}
