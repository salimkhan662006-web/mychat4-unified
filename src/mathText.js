// Finds formulas in an AI reply: $…$ and \(…\) inside a line, $$…$$ and \[…\] on their own.
// The hard part is money: "$5 to $10" must stay as it is written.

const PAIRS = [["$$", "$$", true], ["\\[", "\\]", true], ["\\(", "\\)", false], ["$", "$", false]];
const FENCE = /^\s*(?:`{3,}|~{3,})/;

/** Ordinary words, so "$5 for me and 3$" is a sentence and not a formula. Words inside \text{…} don't count. */
const hasWords = (s) => /(?:^|[\s(/])[A-Za-z]{2,}(?=[\s,.;:)]|$)/.test(s.replace(/\\(?:text\w*|mathrm|operatorname)\s*\{[^{}]*\}/g, " "));

// A single $ is also a price, a variable of a script ($HOME) or a share ($TSLA).
function isFormula(tex, next) {
  if (/^\s|\s$/.test(tex) || /\d/.test(next)) return false; // "$5 and $6", "$5-$10"
  if (/[A-Za-z]/.test(next) && (/[^\w})\]'!]$/.test(tex) || /^[A-Z_]{2,}/.test(tex))) return false; // "$HOME/$USER"; "$n$th" is a formula
  return !/^[-+]?[\d.,]/.test(tex) || !hasWords(tex);
}

/** The formula that starts at `at`: { tex, display, end }, or null when none does. */
export function mathAt(text, at) {
  const pair = PAIRS.find(([open]) => text.startsWith(open, at));
  if (!pair) return null;
  const [open, close, display] = pair;
  if (open === "$" && /\w/.test(text[at - 1] || "")) return null; // US$5
  const from = at + open.length;
  for (let i = from; i < text.length; i++) {
    if (text.startsWith(close, i)) {
      const tex = text.slice(from, i);
      if (!tex.trim() || (open === "$" && !isFormula(tex, text[i + 1] || ""))) return null;
      return { tex: tex.trim(), display, end: i + close.length };
    }
    if (open === "$" && (text[i] === "\n" || text[i] === "`")) return null;
    if (text[i] === "\\") i++; // \$ and \\ belong to the formula
  }
  return null;
}

/** A formula on lines of its own, from line `i`: { tex, end } with `end` = the line after it. */
export function mathBlock(lines, i) {
  if (!/^\s*(?:\$\$|\\\[)/.test(lines[i])) return null;
  let text = "";
  for (let end = i; end < lines.length && lines[end].trim() && !FENCE.test(lines[end]); end++) {
    text += (end > i ? "\n" : "") + lines[end].trim();
    const m = mathAt(text, 0);
    if (m) return m.end === text.length ? { tex: m.tex, end: end + 1 } : null; // words after it: it is part of a sentence
  }
  return null;
}

// Goes through text and hands every formula to `found`, stepping over `code`. Stops when `found` returns true.
function walk(text, found) {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "`") {
      const ticks = /^`+/.exec(text.slice(i))[0];
      const close = text.indexOf(ticks, i + ticks.length);
      if (close < 0) return;
      i = close + ticks.length - 1;
    } else if (text[i] === "$" || text[i] === "\\") {
      const m = mathAt(text, i);
      if (found(i, m)) return;
      if (m) i = m.end - 1;
      else if (text[i] === "\\" || text[i + 1] === "$") i++;
    }
  }
}

/** Puts a formula that runs over several lines on one line, because a paragraph is drawn line by line. */
export function joinMath(text) {
  if (!text.includes("\n")) return text;
  let out = "";
  let last = 0;
  walk(text, (i, m) => {
    if (!m) return;
    out += text.slice(last, i) + text.slice(i, m.end).replace(/\n/g, " ");
    last = m.end;
  });
  return out + text.slice(last);
}

/** While a reply types out: leaves out a formula that is not complete yet, so its code never shows. */
export function hidePartialMath(text) {
  if (!/[$\\]/.test(text)) return text;
  let fence = "";
  let start = 0; // where the paragraph that is being typed begins
  let pos = 0;
  for (const line of text.split("\n")) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark && !fence) fence = mark;
    else if (mark?.startsWith(fence) && !line.trim().slice(mark.length)) fence = "";
    pos += line.length + 1;
    if (pos <= text.length && (mark || !line.trim())) start = pos; // the last line is still being typed
  }
  if (fence) return text;
  let cut = text.length;
  const tail = text.slice(start);
  walk(tail, (i, m) => {
    if (m) return false;
    const rest = tail.slice(i);
    const open = /^(?:\$\$|\\\[|\\\(|\\$)/.test(rest);
    // One $ alone: only when what follows already looks like a formula and not like a price.
    const one = /^\$(?![\s$])[^\n`$]*$/.test(rest) && !/\w/.test(tail[i - 1] || "") && !hasWords(rest.slice(1)) && (!/^\$[-+]?[\d.,]/.test(rest) || /[\\^_=]/.test(rest));
    if (open || one || rest === "$") cut = start + i;
    return cut < text.length;
  });
  return text.slice(0, cut);
}
