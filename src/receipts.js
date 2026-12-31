// Exodus step 5: the data receipt. Our server writes it before a message leaves, and completes it when it knows who got
// it. It holds names of files that were sent, numbers and fingerprints, never a text. Here it is only put into words.
import { createContext } from "react";
import { aiName } from "./aiNames";

// The short lines of the receipts of the open chat: id -> { state, files, ais }.
export const ReceiptLines = createContext(new Map());

export const count = (n, word, more = `${word}s`) => `${Number(n).toLocaleString()} ${n === 1 ? word : more}`;

// What the button says. A receipt that was not read yet, or that is still open, has no numbers to show.
export function receiptSummary(r) {
  if (!r || r.ais === undefined || r.state === "open") return "Receipt";
  if (!r.ais) return "Nothing was shared";
  return r.files ? `Shared ${count(r.files, "file")} with ${count(r.ais, "AI")}` : `Shared with ${count(r.ais, "AI")}`;
}

const DID = { answer: "Answered", files: "Asked for files", change: "Asked to change files" };
const RESULT = {
  silent: ["Got it, gave no answer", "warn"],
  refused: ["Refused it", "warn"],
  unreached: ["Not reached", "off"],
};
const markOf = (t, end) => (t.result === "answered" ? [DID[end] || "Answered", "good"] : RESULT[t.result] || RESULT.silent);

function placeOf(t, hosts) {
  if (t.at === "openrouter") {
    const where = t.result === "unreached" && !hosts.length ? "OpenRouter" : `OpenRouter, ${hosts.length > 1 ? "hosts" : "host"} ${hosts.join(", ") || "not known"}`;
    return `${where}.${t.zdr ? " Only hosts that promise to keep nothing." : ""}`;
  }
  return t.at === "groq" ? "Groq. Our account there is set to keep nothing." : t.at === "google" ? "Google." : "";
}

// One line for each AI, in the order they were tried, also when it was asked twice (first for files, then to answer).
export function whoGotIt(rounds) {
  const all = new Map();
  const every = new Set();
  for (const round of rounds) {
    const files = (round.got?.files || []).map((f) => f.id);
    if ((round.to || []).some((t) => t.result !== "unreached")) files.forEach((f) => every.add(f));
    for (const t of round.to || []) {
      const who = all.get(t.ai) || { ai: t.ai, name: aiName(t.ai), last: t, hosts: new Set(), marks: [], files: new Set() };
      const [label, tone] = markOf(t, round.end);
      who.last = t;
      who.tone = tone;
      if (who.marks.at(-1) !== label) who.marks.push(label);
      (t.hosts || []).forEach((h) => who.hosts.add(h.name));
      if (t.result !== "unreached") files.forEach((f) => who.files.add(f));
      all.set(t.ai, who);
    }
  }
  return [...all.values()].map((w) => ({
    ai: w.ai,
    name: w.name,
    tone: w.tone,
    mark: w.marks.map((m, i) => (i ? m[0].toLowerCase() + m.slice(1) : m)).join(", then "),
    place: placeOf(w.last, [...w.hosts]),
    note: [
      w.last.result !== "unreached" && w.files.size < every.size ? `Got ${w.files.size} of the ${every.size} files.` : "",
      w.ai === "openrouter" ? "This is the last backup. It is used only when no other AI could answer." : "",
    ].filter(Boolean).join(" "),
  }));
}

// What went out, all rounds together: the same file is listed once, with every part that was sent.
export function whatWasSent(rounds) {
  const files = new Map();
  let box = null;
  for (const { got } of rounds) {
    box = got?.box || box;
    for (const f of got?.files || []) {
      const have = files.get(f.id) || { id: f.id, name: f.name, hidden: 0, parts: new Map() };
      have.hidden = Math.max(have.hidden, f.hidden || 0);
      for (const p of f.parts || []) have.parts.set(p.n, p);
      files.set(f.id, have);
    }
  }
  const most = (side, key) => rounds.reduce((n, r) => Math.max(n, Number(r[side]?.[key]) || 0), 0);
  const list = [...files.values()].map((f) => {
    const parts = [...f.parts.values()].sort((a, b) => a.n - b.n);
    return { ...f, parts, chars: parts.reduce((n, p) => n + (p.chars || 0), 0) };
  });
  return {
    box,
    files: list,
    message: most("got", "message"),
    earlier: most("got", "earlier"),
    notes: most("got", "notes"),
    instructions: rounds.some((r) => r.got?.instructions),
    map: rounds.some((r) => r.got?.map),
    pictures: most("got", "pictures"),
    stills: most("got", "stills"),
    names: Number(rounds.at(-1)?.got?.names) || 0,
    waiting: most("got", "waiting"),
    hidden: list.reduce((n, f) => n + f.hidden, 0),
    leftOut: most("stayed", "left_out") + most("stayed", "rules"),
    notCounted: rounds.some((r) => r.stayed?.repo) && !rounds.some((r) => Number.isInteger(r.stayed?.rules)),
    older: most("stayed", "older") > 0,
  };
}

// Is this still the text that was sent? The server saved a fingerprint of the first `chars` characters. null = can't tell.
export async function sameText(text, part) {
  if (!part?.sha || !globalThis.crypto?.subtle) return null;
  const sent = Array.from(text).slice(0, part.chars).join("");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sent));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("").startsWith(part.sha);
}
