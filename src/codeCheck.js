// SEC-2 part 4: looks for well-known risky habits in code the AI wrote, on this device and without AI. It knows a short
// list of patterns, so "nothing found" never means "safe", and the app never says so.
// No regex lookbehind: older phones lack it.
import { findSecret } from "./secretCheck";

// Where typed or outside text can come from. Without one of these, putting text on the page as code is harmless.
const OUTSIDE = /\.value\b|\bprompt\s*\(|\blocation\.|URLSearchParams|localStorage|sessionStorage|FormData|FileReader|contenteditable|\bfetch\s*\(|postMessage|\.files\b|\boninput\b|\bonchange\b/i;

const WEB = [
  {
    id: "html",
    test: (line, all) => {
      const m = line.match(/\.(?:innerHTML|outerHTML)\s*\+?=(?!=)\s*(.*)$|\binsertAdjacentHTML\s*\([^,]*,\s*(.*)$|\bdocument\.write(?:ln)?\s*\((.*)$|dangerouslySetInnerHTML\s*=\s*(.*)$/);
      if (!m || !OUTSIDE.test(all)) return false;
      const put = m.slice(1).find((x) => x !== undefined).trim();
      if (!put && /=\s*$/.test(line)) return true; // what is put there stands on the next line
      // a plain text between quotes is fine; anything put together from parts may carry typed text
      return !/^(?:"[^"]*"|'[^']*'|`[^`$]*`)\s*\)?\s*;?\s*(?:\/\/.*|\}.*)?$/.test(put) && !/^[^\w`"'([]*$/.test(put);
    },
    title: "typed text may be put on the page as code.",
    why: "On a real website, someone could type a script that runs for your visitors.",
    fix: "Show typed text only as text (textContent), never as HTML.",
  },
  {
    id: "eval",
    test: (line) => /(?:^|[^\w.$])eval\s*\(|\bnew\s+Function\s*\(|\bset(?:Timeout|Interval)\s*\(\s*["'`]/.test(line),
    title: "text is run as code.",
    why: "Whoever controls that text controls the page.",
    fix: "Do it without eval, new Function or a text in setTimeout.",
  },
  {
    id: "password",
    test: (line) => /\bpass(?:word|code|wd)?\w*(?:\.value)?\s*={2,3}\s*["'`][^"'`]+["'`]|["'`][^"'`]+["'`]\s*={2,3}\s*\w*pass(?:word|code)/i.test(line),
    title: "a password is checked inside the page.",
    why: "Every visitor can read the page's code, and with it the password.",
    fix: "Do not check a password in the page. Say in your note that a real login needs a server.",
  },
  {
    id: "script",
    test: (line) => /<script[^>]+src\s*=\s*["']?(?:https?:)?\/\//i.test(line),
    title: "code is loaded from another website.",
    why: "If that website is changed or hacked, your page runs its code. It doesn't load in the canvas.",
    fix: "Do it without loading code from another website.",
  },
  {
    id: "send",
    test: (line) => /<form[^>]+action\s*=\s*["']?(?:https?:)?\/\/|\bfetch\s*\(\s*["'`](?:https?:)?\/\/|\bsendBeacon\s*\(|\bnew\s+(?:WebSocket|EventSource)\s*\(|\.open\s*\(\s*["'`]\w+["'`]\s*,\s*["'`](?:https?:)?\/\/|(?:\.src|\.href|\blocation)\s*=\s*(?:["'](?:https?:)?\/\/[^"']*["']\s*\+|`(?:https?:)?\/\/[^`]*\$\{)/i.test(line),
    title: "something is sent to or loaded from another website.",
    why: "Check that you know this address and that no private data goes there.",
    fix: "Do it without sending anything to another website.",
  },
];
const SQL = {
  id: "sql",
  test: (line) => /\b(?:query|execute|executemany|raw)\s*\(\s*(?:f["']|`[^`]*\$\{|["'`][^"'`]*\b(?:select|insert|update|delete)\b[^"'`]*["'`]\s*(?:\+|%|\.format))/i.test(line),
  title: "typed text may become part of a database command.",
  why: "Someone could type a command that reads or deletes your data.",
  fix: "Use placeholders (parameters) for every value in the database command.",
};
const PYTHON = [
  {
    id: "eval",
    test: (line) => /(?:^|[^\w.])(?:eval|exec)\s*\(/.test(line),
    title: "text is run as code.",
    why: "Whoever types that text can do anything the script can do.",
    fix: "Do it without eval or exec.",
  },
  {
    id: "shell",
    test: (line) => /\bos\.(?:system|popen)\s*\(|\bshell\s*=\s*True/.test(line),
    title: "a command is run on the computer.",
    why: "If typed text ends up in that command, someone could run their own.",
    fix: "Do it without os.system, os.popen or shell=True.",
  },
  {
    id: "pickle",
    test: (line) => /\b(?:pickle|marshal|dill)\.loads?\s*\(|\byaml\.load\s*\((?!.*Safe)/.test(line),
    title: "a file is opened in a way that can run code.",
    why: "A file from someone else could take over your computer.",
    fix: "Use json, or yaml.safe_load, instead.",
  },
  {
    id: "delete",
    test: (line) => /\bshutil\.rmtree\s*\(|\bos\.(?:remove|unlink|rmdir|removedirs)\s*\(|\.unlink\s*\(/.test(line),
    title: "files are deleted.",
    why: "In the canvas that is harmless. On your own computer the files are gone for good.",
    fix: "Do it without deleting files, or ask the person before each file is deleted.",
  },
  {
    id: "tls",
    test: (line) => /\bverify\s*=\s*False/.test(line),
    title: "a safety check of the connection is switched off.",
    why: "Someone in between could read or change what is sent.",
    fix: "Keep the certificate check on (no verify=False).",
  },
];

function rulesFor(lang) {
  if (["html", "htm", "svg", "javascript", "js", "jsx", "typescript", "ts", "tsx", "vue"].includes(lang)) return [...WEB, SQL];
  if (["python", "py"].includes(lang)) return [...PYTHON, SQL];
  return [];
}

// What to look at: [{ id, line, title, why, fix }], in the order of the lines. With `before`, only what is new since then.
export function checkCode(text, lang, before) {
  const all = String(text || "");
  const rules = rulesFor(lang);
  const known = new Set();
  if (before !== undefined) for (const l of String(before).split("\n")) known.add(l.trim());
  const comment = ["python", "py"].includes(lang) ? /^\s*#/ : /^\s*(?:\/\/|\*|\/\*|<!--)/;
  const found = [];
  if (rules.length) {
    all.split("\n").forEach((line, i) => {
      if (line.length > 5000 || comment.test(line) || known.has(line.trim())) return;
      for (const r of rules) if (r.test(line, all)) found.push({ id: r.id, line: i + 1, title: r.title, why: r.why, fix: r.fix });
    });
  }
  const secret = findSecret(all);
  if (secret && !known.has(all.split("\n")[secret.line - 1].trim())) {
    found.push({
      id: "secret", line: secret.line, title: `this looks like ${secret.label}.`,
      why: "Everyone who gets this code can read it.", fix: "Do not write a key or password in the code.",
    });
  }
  return found.sort((a, b) => a.line - b.line);
}
