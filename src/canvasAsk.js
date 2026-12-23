// Canvas C3: small helpers for "the AI builds and changes a canvas". Nothing here talks to a server.
export const MAX_REQUEST = 4000; // the same limit as the server

const VERB = "(?:make|build|create|code|design|develop|write|generate|program)";
const THING =
  "(?:web ?pages?|web-?sites?|landing pages?|home ?pages?|pages?|web ?apps?|apps?|games?|timers?|stop ?watch(?:es)?|countdowns?|calculators?|quiz(?:zes)?|clocks?|dashboards?|widgets?|to-?do lists?|check ?lists?|converters?|simulators?|simulations?|animations?|flash ?cards?|counters?|trackers?|generators?|playgrounds?)";
const START = "^\\s*(?:(?:hi|hey|hello|ok|okay|now|then|please|pls)[,!. ]+)*(?:(?:can|could|would|will) you (?:please )?|please |i(?:'d| would)? (?:want|need|like) (?:you )?to |help me |let'?s )?";
// "make me a study timer", "can you build a small quiz about planets", "I want to create a landing page"
const ASKS = new RegExp(
  `${START}${VERB}\\b[^.?!\\n]{0,80}?\\b${THING}\\b`,
  "i"
);
// Things that have a button of their own, or that a page in the browser is not.
const NOT =
  /\b(?:images?|pictures?|photos?|logos?|posters?|drawings?|power ?points?|presentations?|slides?|spreadsheets?|excel|essays?|stor(?:y|ies)|poems?|e-?mails?|letters?|reports?|summar(?:y|ies)|plans?|ideas?|names?|list of|python|java|kotlin|swift|flutter|android|ios|react|sql|pages? (?:essay|report|story|summary|long)|explain|word doc(?:ument)?s?)\b/i;

// Canvas C5: "write a Python script that asks for marks", "make a quiz game in Python". A question about a piece of
// Python stays in the chat, and so does everything a script in the browser can't do (packages, windows, the internet,
// the files on the computer).
const PY_THING = "(?:scripts?|programs?|games?|apps?|tools?|calculators?|quiz(?:zes)?|converters?|generators?|simulat(?:ors?|ions?)|timers?|trackers?)";
const PY_ASKS = new RegExp(
  `${START}${VERB}\\b[^.?!\\n]{0,60}?(?:\\bpython\\b[^.?!\\n]{0,40}?\\b${PY_THING}\\b|\\b${PY_THING}\\b[^.?!\\n]{0,60}?\\b(?:in|with|using) python\\b)`,
  "i"
);
const NOT_PY =
  /\b(?:numpy|pandas|matplotlib|scipy|sklearn|tensorflow|pytorch|opencv|requests library|flask|django|fastapi|streamlit|tkinter|gui|pygame|turtle|selenium|scrap(?:e|es|er|ing)|bots?|apis?|servers?|web ?(?:sites?|pages?|apps?)|android|ios|excel|pdfs?|e-?mails?|images?|pictures?|photos?|videos?|download(?:s|er|ing)?|folders?|director(?:y|ies)|desktop|my (?:computer|pc|laptop|files?)|explain|essays?|threads?)\b/i;

// What the canvas can build from this message: "html" (a web page), "python" or null. Decided on this device, while
// you type. `chosen` = the person picked "New canvas", so only the kind is still open.
export function canvasKindFor(text, chosen = false) {
  const head = String(text || "").slice(0, 300);
  const page = /\b(?:pages?|(?:web-?)?sites?)\b/i.test(head);
  if (!page && (chosen ? /\bpython\b/i.test(head) : PY_ASKS.test(head) && !NOT_PY.test(head))) return "python";
  return chosen || wantsPage(head) ? "html" : null;
}

function wantsPage(head) {
  const m = head.match(ASKS);
  if (m && /\bwrite\b/i.test(m[0]) && /\bpages?$/i.test(m[0]) && !/\b(?:web|landing|home) ?pages?$/i.test(m[0])) return false; // "write a page about Rome" is text
  return !!m && !NOT.test(m[0]) && !NOT.test(head.slice(m[0].length, m[0].length + 40));
}

export const placesText = (n) => (n === 1 ? "1 place changed" : `${n} places changed`);
export const linesText = (l) => (l.first === l.last ? `Line ${l.first}` : `Lines ${l.first} to ${l.last}`);

// The AI's own note, or a plain sentence when it wrote none (it often doesn't for a new page).
export function replyFor(done) {
  const note = String(done.note || "").trim();
  if (note) return note;
  if (done.kind === "new") return "Your canvas is ready.";
  return `Done. ${done.places === 1 ? "1 place was" : `${done.places} places were`} changed.`;
}

// What a chat message remembers about a canvas. Only ids and counts.
export function cardFrom(meta) {
  if (!meta || typeof meta.id !== "string" || !Number.isInteger(meta.version)) return null;
  return {
    id: meta.id,
    version: meta.version,
    ...(Number.isInteger(meta.places) ? { places: meta.places } : {}),
    ...(meta.made === true ? { made: true } : {}),
  };
}

// SEC-2 part 4: does an AI change wait for Apply? Yes, unless the person switched that off on this device.
const APPLY_KEY = "isahiriai.canvas.applyAtOnce";
export function appliesAtOnce() {
  try {
    return localStorage.getItem(APPLY_KEY) === "1";
  } catch {
    return false;
  }
}
export function setAppliesAtOnce(on) {
  try {
    if (on) localStorage.setItem(APPLY_KEY, "1");
    else localStorage.removeItem(APPLY_KEY);
  } catch {
    // storage unavailable: changes keep waiting for Apply
  }
}
export const suggestsText = (n) => (n === 1 ? "The AI suggests 1 change." : `The AI suggests ${n} changes.`);
