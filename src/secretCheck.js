// SEC-2 part 4: looks for keys and passwords in what is about to go to the AI. It runs on this device, without AI, and
// nothing it finds is stored, sent or logged. The server has the same kinds in boxes.py, for workforce files.
// No regex lookbehind: older phones lack it.

const KINDS = [
  ["a private key", /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/g],
  ["an AWS key", /\b(?:AKIA|ASIA)[A-Z0-9]{10,}\b/g],
  ["a Stripe key", /\b(?:[sr]k_(?:live|test)_[A-Za-z0-9_]{4,}|whsec_[A-Za-z0-9+/=]{16,})/g],
  ["a Google key", /\b(?:AIza[0-9A-Za-z_-]{10,}|GOCSPX-[A-Za-z0-9_-]{20,}|ya29\.[A-Za-z0-9_-]{20,})/g],
  ["a Supabase key", /\b(?:sb_secret_[A-Za-z0-9_-]{10,}|sbp_[A-Za-z0-9]{20,})/g],
  ["a Slack key", /\b(?:xox[baprs]-[A-Za-z0-9-]{10,}|xapp-[A-Za-z0-9-]{10,}|xoxe\.[A-Za-z0-9.-]{10,}|hooks\.slack\.com\/services\/[A-Za-z0-9/]{16,})/g],
  ["a GitHub or GitLab key", /\b(?:gh[pousr]_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,}|glpat-[A-Za-z0-9_-]{16,})/g],
  ["an AI provider's key", /\b(?:sk-(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9]{8,}|tvly-[A-Za-z0-9-]{8,}|hf_[A-Za-z0-9]{30,})/g],
  ["an access key", /\b(?:npm_[A-Za-z0-9]{30,}|SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|\d{8,10}:AA[A-Za-z0-9_-]{30,}|re_(?=[A-Za-z0-9_]*\d)[A-Za-z0-9_]{16,})/g],
  ["a database address with its password", /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s:/@]+:[^\s@/]+@/gi],
  ["a login token", /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  // password = "..." in code, between quotes
  ["a password", /(?:password|passwd|passphrase|secret|api[_-]?key|access[_-]?token)["']?\s*[:=]\s*(["'`])([^"'`\s<>${}]{6,})\1/gi],
  // DB_PASSWORD=abc123 or api_key: abc123, with or without quotes: only a value with a digit in it
  ["a password", /(?:pass(?:word|wd|code|phrase)|pwd|secret|token(?!s)|(?:api|access|private|secret|auth)[_-]?key)\w{0,20}["']?[ \t]*[:=][ \t]*["'`]?(?=[^\s"'`]{0,200}\d)([A-Za-z0-9_+/!@#$%^&*~?-][A-Za-z0-9_+/=!@#$%^&*~?-]{5,200})(?=["'`\s,;<]|$)/gi],
  // "my password is hunter22" in words: only a value with a digit or a sign in it
  ["a password", /\b(?:password|passcode|passphrase|(?:api|access|private|secret)[ _-]?key)\s*(?:is|:|=)\s*(?=\S{0,200}[\d!@#$%^&*])([^\s"'`<>(){};,]{6,})/gi],
];
// Words that stand in for a value. "test" or "example" with a number in it may be a real one, so that is asked about.
const STANDS_IN = /^(?:your|enter|insert|placeholder|change[_ -]?me|x{3,}|\*{3,}|•{3,}|\.{3,})/i;
const EXAMPLE = /^(?:my|the|some|test|example|sample|change|password|secret)\D*$/i;
// The numbers payment companies publish for testing
const TEST_CARDS = new Set(["4242424242424242", "4111111111111111", "5555555555554444", "4000056655665556", "378282246310005", "4012888888881881"]);

// A Supabase key for the browser is public on purpose.
function isPublicToken(token) {
  try {
    return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "anon";
  } catch {
    return false;
  }
}

function isCard(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2) n = n > 4 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  return sum % 10 === 0 && !/^(\d)\1+$/.test(digits) && !TEST_CARDS.has(digits);
}

function hidden(label, value) {
  if (label === "a private key") return "-----BEGIN PRIVATE KEY----- ••••";
  if (label === "a password" || value.length < 16) return "••••••••";
  if (label === "a database address with its password") return `${value.slice(0, value.indexOf("://") + 3)}••••••••`;
  const start = value.match(/^(?:[a-z]{2,6}[_-](?:live|test|secret|pat)_|[A-Za-z0-9]{2,5}[_.-]|[A-Z]{4})/);
  return `${start ? start[0] : ""}••••••••${value.slice(-4)}`;
}

// The first key or password in the text: { label, shown, line, lastLine, value }, or null. `shown` never has the whole value.
// `allowed` = values the person chose to send this one time.
export function findSecret(text, allowed = new Set()) {
  const all = String(text || "");
  const at = (index) => all.slice(0, index).split("\n").length;
  let first = null;
  const take = (label, value, index, length) => {
    if (allowed.has(value) || (first && first.index <= index)) return;
    first = { label, value, index, line: at(index), lastLine: at(index + length), shown: hidden(label, value) };
  };
  for (const [label, pattern] of KINDS) {
    for (const m of all.matchAll(pattern)) {
      const value = label === "a password" ? m[m.length - 1] : m[0];
      if (label === "a password" && (STANDS_IN.test(value) || EXAMPLE.test(value))) continue;
      if (label === "a password" && /^\d+$/.test(value) && !/^(?:pass|pwd)/i.test(m[0])) continue; // a plain number
      if (label === "a login token" && isPublicToken(value)) continue;
      take(label, value, m.index, m[0].length);
      if (!allowed.has(value)) break; // later ones of this kind come after it
    }
  }
  for (const m of all.matchAll(/\b(?:\d[ -]?){12,18}\d\b/g)) {
    const digits = m[0].replace(/\D/g, "");
    const next = all[m.index + m[0].length];
    if (all[m.index - 1] !== "." && next !== "." && /^[3-6]/.test(digits) && isCard(digits)) take("a card number", m[0], m.index, m[0].length);
  }
  return first;
}
