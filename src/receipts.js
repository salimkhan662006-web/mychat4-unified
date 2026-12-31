// Exodus step 5: the data receipt. Our server writes it before a message leaves, and completes it when it knows who got
// it. It holds names of files that were sent, numbers and fingerprints, never a text. Here it is only put into words.
import { createContext } from "react";
import { aiName } from "./aiNames";

// The short lines of the receipts of the open chat: id -> { state, files, ais }.
export const ReceiptLines = createContext(new Map());

export const count = (n, word, more = `${word}s`) => `${Number(n).toLocaleString()} ${n === 1 ? word : more}`;

// Opens "Everything shared in this chat" (SharedInChat.jsx). null where nothing is kept: an incognito chat.
export const ShowShared = createContext(null);

const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);
const arrived = (t) => t.result !== "unreached";

// What the button says. A receipt that was not read yet, or that is still open, has no numbers to show.
// Tavily is a company, not an AI, so it is named and not counted. The short line of a search doesn't say whether Tavily
// was reached when no AI was, so then the button makes no claim.
export function receiptSummary(r) {
  if (!r || r.ais === undefined || r.state === "open") return "Receipt";
  const tavily = r.rounds ? r.rounds.some((x) => (x.to || []).some((t) => t.service === "tavily" && arrived(t))) : r.kind === "search" && r.ais > 0;
  if (!r.ais && !tavily) return !r.rounds && (r.kind === "search" || r.kind === "verify") ? "Receipt" : "Nothing was shared";
  const who = listed([tavily && "Tavily", r.ais > 0 && count(r.ais, "AI")].filter(Boolean));
  return r.files ? `Shared ${count(r.files, "file")} with ${who}` : `Shared with ${who}`;
}

// Two receipts of the same thing, one after the other: a picture and its prompt, a question and the change it led to.
// When the server saved them it already put them together, and `b` holds everything.
export function joinReceipts(a, b) {
  if (!a?.rounds || !b || b.saved) return b || a || null;
  const rounds = [...a.rounds, ...b.rounds];
  const went = rounds.filter((r) => (r.to || []).some(arrived));
  return {
    ...b,
    id: a.id,
    created_at: a.created_at,
    rounds,
    files: new Set(went.flatMap((r) => (r.got?.files || []).map((f) => f.id))).size,
    ais: new Set(went.flatMap((r) => r.to.filter((t) => t.ai && arrived(t)).map((t) => t.ai))).size,
  };
}

const DID = {
  answer: "Answered",
  files: "Asked for files",
  change: "Asked to change files",
  document: "Asked for the whole document",
  unusable: "Answered, but it could not be used",
  compared: "Compared",
  written: "Wrote the change",
  picture: "Made the picture",
};
const RESULT = {
  silent: ["Got it, gave no answer", "warn"],
  refused: ["Refused it", "warn"],
  unreached: ["Not reached", "off"],
};
function markOf(t, round) {
  if (t.result !== "answered") return RESULT[t.result] || RESULT.silent;
  if (t.service) return [round.got?.links ? "Opened the pages" : "Searched the web", "good"];
  return [DID[round.end] || "Answered", round.end === "unusable" ? "warn" : "good"];
}

function placeOf(t, hosts) {
  if (t.at === "openrouter") {
    const where = t.result === "unreached" && !hosts.length ? "OpenRouter" : `OpenRouter, ${hosts.length > 1 ? "hosts" : "host"} ${hosts.join(", ") || "not known"}`;
    return `${where}.${t.zdr ? " Only hosts that promise to keep nothing." : ""}`;
  }
  return {
    groq: "Groq. Our account there is set to keep nothing.",
    google: "Google.",
    bfl: "Black Forest Labs, the company that makes the picture.",
    tavily: "A search company, not an AI. Its terms let it keep what it gets and train on it.",
  }[t.at] || "";
}

// A company that got only a piece of what the receipt lists.
function onlyGot(t, got) {
  if (t.service === "tavily") return got?.links ? "Got only the addresses of the pages." : "Got only your question.";
  return t.at === "bfl" ? "Got only the finished prompt and the size." : "";
}

// One line for each AI, in the order they were tried, also when it was asked twice (first for files, then to answer).
export function whoGotIt(rounds) {
  const all = new Map();
  const every = new Set();
  for (const round of rounds) {
    const files = (round.got?.files || []).map((f) => f.id);
    if ((round.to || []).some(arrived)) files.forEach((f) => every.add(f));
    for (const t of round.to || []) {
      const id = t.ai || t.service;
      const who = all.get(id) || { id, name: aiName(id), last: t, got: false, hosts: new Set(), marks: [], files: new Set() };
      const [label, tone] = markOf(t, round);
      who.last = t;
      who.tone = tone;
      who.only = onlyGot(t, round.got);
      if (who.marks.at(-1) !== label) who.marks.push(label);
      (t.hosts || []).forEach((h) => who.hosts.add(h.name));
      if (arrived(t)) {
        who.got = true;
        files.forEach((f) => who.files.add(f));
      }
      all.set(id, who);
    }
  }
  return [...all.values()].map((w) => ({
    id: w.id,
    name: w.name,
    got: w.got,
    only: w.got && w.only, // others may have got more
    tone: w.tone,
    mark: w.marks.map((m, i) => (i ? m[0].toLowerCase() + m.slice(1) : m)).join(", then "),
    place: placeOf(w.last, [...w.hosts]),
    warn: w.last.service === "tavily",
    note: [
      w.got && w.only,
      w.got && !w.only && w.files.size < every.size ? `Got ${w.files.size} of the ${every.size} files.` : "",
      w.id === "openrouter" ? "This is the last backup. It is used only when no other AI could answer." : "",
    ].filter(Boolean).join(" "),
  }));
}

// "Everything shared in this chat": the same words for the totals of the server.
export const placeInTotal = (w) => placeOf({ ...w, result: "answered" }, w.hosts || []);

// What went out, all rounds together: the same file is listed once, with every part that was sent.
export function whatWasSent(rounds) {
  const files = new Map();
  let box = null;
  for (const round of rounds) {
    const got = round.got;
    box = got?.box || box;
    for (const f of got?.files || []) {
      const have = files.get(f.id) || { id: f.id, name: f.name, hidden: 0, whole: 0, how: "", parts: new Map() };
      have.hidden = Math.max(have.hidden, f.hidden || 0);
      if (!f.parts?.length) { // not one of the numbered parts: the whole text, or a piece of it
        have.whole = Math.max(have.whole, f.chars || 0);
        have.how = got.sentences ? "the matching passages" : got.map ? "its first lines" : "the whole file";
      }
      for (const p of f.parts || []) have.parts.set(p.n, p);
      files.set(f.id, have);
    }
  }
  const most = (side, key) => rounds.reduce((n, r) => Math.max(n, Number(r[side]?.[key]) || 0), 0);
  const list = [...files.values()].map((f) => {
    const parts = [...f.parts.values()].sort((a, b) => a.n - b.n);
    return { ...f, parts, chars: Math.max(f.whole, parts.reduce((n, p) => n + (p.chars || 0), 0)) };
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
    names: Number(rounds.findLast((r) => r.got?.names !== undefined)?.got.names) || 0,
    // Part B: what the other features send
    document: most("got", "document"),
    prior: most("got", "prior"),
    pages: most("got", "pages"),
    links: most("got", "links"),
    sentences: most("got", "sentences"),
    canvas: most("got", "canvas"),
    error: most("got", "error"),
    task: most("got", "task"),
    compared: rounds.some((r) => r.got?.compared),
    answer: most("got", "answer"),
    pictureNotes: most("got", "picture_notes"),
    picturePrompt: most("got", "picture_prompt"),
    waiting: most("got", "waiting"),
    hidden: list.reduce((n, f) => n + f.hidden, 0) + most("got", "document_hidden"),
    leftOut: most("stayed", "left_out") + most("stayed", "rules"),
    notCounted: rounds.some((r) => r.stayed?.repo) && !rounds.some((r) => Number.isInteger(r.stayed?.rules)),
    older: most("stayed", "older") > 0,
    chat: rounds.every((r) => r.stayed?.chat),
  };
}

// Is this still the text that was sent? The server saved a fingerprint of the first `chars` characters. null = can't tell.
export async function sameText(text, part) {
  if (!part?.sha || !globalThis.crypto?.subtle) return null;
  const sent = Array.from(text).slice(0, part.chars).join("");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sent));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("").startsWith(part.sha);
}
