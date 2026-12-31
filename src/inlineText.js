// Finds bold, code, links and so on inside one line of an AI reply. Markdown.jsx draws the result, and linksIn() lists
// the links for the box under the answer, so the box and the text can never disagree about what a link is.

import { mathAt } from "./mathText";

// Endings of plain names such as python.org that become links. Kept short on purpose: main.py, README.md, Node.js or
// System.Net are not websites. A name must be in small letters; a full https:// address always counts.
const NAME = "(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:com|org|net|in|edu|gov|io|dev|ai|co|info|uk|pk|eu)(?![\\w-]|\\.\\w)(?:/[^\\s<>\"|`\\u27e6]*)?";
const PACKAGE = /^(?:com|org|net|io|in|java|javax)\./; // com.example.dev is a package name, not a website

// One pass finds the earliest inline token. Order inside the regex matters:
// code first (nothing inside code is parsed), then links, bold, strike, italic, escapes, plain addresses.
const INLINE = new RegExp(
  [
    "(`+)([^`]|[^`][\\s\\S]*?[^`])\\1(?!`)", // 1,2 code
    "\\[([^\\]\\n]+)\\]\\(\\s*<?((?:[^()\\s<>]|\\([^()\\s<>]*\\))+)>?(?:\\s+(?:\"[^\"\\n]*\"|'[^'\\n]*'))?\\s*\\)", // 3,4 link; the address may hold (brackets)
    "(?:\\$\\$?|\\\\[(\\[])", // where a formula may start; mathText.js decides
    "\\*\\*(?=\\S)([\\s\\S]*?\\S)\\*\\*", // 5 bold **
    "__(?=\\S)([\\s\\S]*?\\S)__(?!\\w)", // 6 bold __
    "~~(?=\\S)([\\s\\S]*?\\S)~~", // 7 strike
    "(^|[^\\w*])\\*(?=[^\\s*])([^*\\n]*?[^\\s*])\\*(?![\\w*])", // 8,9 italic *
    "(^|[^\\w])_(?=[^\\s_])([^_\\n]*?[^\\s_])_(?!\\w)", // 10,11 italic _
    "\\\\([\\\\`*_{}\\[\\]()#+\\-.!~|>$])", // 12 escaped character
    "\u27e6(\\d{1,3})\u27e7", // 13 IM-5a citation marker
    `(^|[^\\w@/.:=&?#%+-])((?:https?://|www\\.)[^\\s<>"|\`\\u27e6]+|${NAME})(?!@)`, // 14,15 a plain address
  ].join("|")
);

/** The link an address leads to, or null when it is not a web or mail address. */
export function safeHref(url) {
  return /^(https?:\/\/|mailto:)/i.test(url) ? url : null;
}

// A sentence can end right after an address: "see https://a.org/x." or "(see https://a.org/x)".
function trimAddress(address) {
  const count = (c) => address.split(c).length - 1;
  const spare = { ")": count(")") - count("("), "]": count("]") - count("[") }; // closing brackets without an opening one
  let end = address.length;
  for (; end > 0; end--) {
    const last = address[end - 1];
    if (spare[last] > 0) spare[last]--;
    else if (!/[.,;:!?'"*_~\u0964\u06d4\u060c\u061f\u201c\u201d\u2019\u2026]/.test(last)) break;
  }
  return address.slice(0, end);
}

/** The parts of one line, in order: { type, text } with type text, code, math, link, address, bold, strike, italic or cite. */
export function inlineTokens(text) {
  const out = [];
  let rest = text;
  const plain = (s) => {
    if (!s) return;
    if (out[out.length - 1]?.type === "text") out[out.length - 1].text += s;
    else out.push({ type: "text", text: s });
  };
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      plain(rest);
      break;
    }
    let end = m.index + m[0].length;
    if (/^(?:\$\$?|\\[([])$/.test(m[0])) {
      const start = text.length - rest.length + m.index;
      const math = mathAt(text, start);
      plain(rest.slice(0, m.index) + (math ? "" : m[0].replace("\\", "")));
      if (math) out.push({ type: "math", text: math.tex, display: math.display });
      rest = text.slice(math ? math.end : start + m[0].length);
      continue;
    }
    // <https://a.org> is Markdown for a plain address: the two signs around it are not shown.
    const wrapped = m[14] === "<" && rest[end] === ">" && /^https?:/.test(m[15]) && trimAddress(m[15]) === m[15];
    // Some patterns capture the character in front; it stays plain text.
    plain(rest.slice(0, m.index) + (m[8] ?? m[10] ?? (wrapped ? "" : m[14]) ?? ""));
    if (m[2] !== undefined) out.push({ type: "code", text: m[2].replace(/^ (.*) $/, "$1") });
    else if (m[3] !== undefined) out.push({ type: "link", text: m[3], href: safeHref(m[4]) });
    else if (m[5] !== undefined || m[6] !== undefined) out.push({ type: "bold", text: m[5] ?? m[6] });
    else if (m[7] !== undefined) out.push({ type: "strike", text: m[7] });
    else if (m[9] !== undefined || m[11] !== undefined) out.push({ type: "italic", text: m[9] ?? m[11] });
    else if (m[12] !== undefined) plain(m[12]);
    else if (m[13] !== undefined) out.push({ type: "cite", n: Number(m[13]) });
    else {
      const address = trimAddress(m[15]);
      end -= m[15].length - address.length;
      const full = /^https?:\/\/[^/]*\w/.test(address);
      if (full || (/^[^/]*\w\.\w/.test(address) && !address.startsWith("http") && !PACKAGE.test(address))) {
        out.push({ type: "address", text: address, href: full ? address : `https://${address}` });
        if (wrapped) end++;
      } else plain(wrapped ? `<${address}` : address);
    }
    rest = rest.slice(end);
  }
  return out;
}

const FENCE = /^\s*(`{3,}|~{3,})\s*[^\s`]*\s*$/;

const sameAs = (href) => href.replace(/^https?:\/\/(?:www\.)?/, "").replace(/\/+$/, "");

/**
 * The web addresses an AI reply links to, each once, in order. Addresses inside code are left out, as on the screen.
 * A name such as python.org is left out when the reply also gives its full address, https://www.python.org/.
 */
export function linksIn(text) {
  const found = new Map(); // address -> true when it is written in full somewhere
  const look = (s) => {
    for (const t of inlineTokens(s)) {
      if (t.type === "link" || t.type === "address") {
        if (/^https?:/i.test(t.href || "")) found.set(t.href, found.get(t.href) || t.type === "link" || t.text === t.href);
      } else if (t.type === "bold" || t.type === "strike" || t.type === "italic") look(t.text);
    }
  };
  let fence = null;
  for (const line of String(text || "").split(/\r\n?|\n/)) {
    const mark = FENCE.exec(line)?.[1];
    if (fence) {
      if (mark?.startsWith(fence) && /^\s*[`~]+\s*$/.test(line)) fence = null;
    } else if (mark) fence = mark;
    else look(line);
  }
  const full = new Set([...found].filter(([, whole]) => whole).map(([href]) => sameAs(href)));
  return [...found].filter(([href, whole]) => whole || !full.has(sameAs(href))).map(([href]) => href);
}
