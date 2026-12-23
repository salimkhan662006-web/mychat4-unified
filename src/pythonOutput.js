// Canvas C5: what a script prints, put together the way a terminal does. Pure text work.
// Colour codes are left out. "\r" goes back to the start of the line (progress bars), "clear screen" empties it.
/* eslint-disable no-control-regex */
const CLEAR = /\u001b\[[23]J|\u001bc/;
const CODES = /\u001b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[@-Z\\-_])/g;

function lineStarts(text) {
  if (!text.includes("\r")) return text;
  const lines = text.split("\n");
  return lines.map((line, i) => {
    let end = line.length;
    while (end && line[end - 1] === "\r") end -= 1;
    const open = i === lines.length - 1 && end < line.length ? "\r" : ""; // the next words go over this line
    return line.slice(line.lastIndexOf("\r", end - 1) + 1, end) + open;
  }).join("\n");
}

// parts: [{ kind, text }]. Answers a new list with `text` at its end.
export function addOutput(parts, kind, text) {
  if (typeof text !== "string" || !text) return parts;
  let have = parts;
  const cleared = text.split(CLEAR);
  if (cleared.length > 1) have = [];
  const more = cleared.at(-1).replace(CODES, "");
  if (!more) return have;
  const last = have.at(-1);
  if (last?.kind !== kind) return [...have, { kind, text: lineStarts(more) }];
  return [...have.slice(0, -1), { kind, text: lineStarts(last.text + more) }];
}
