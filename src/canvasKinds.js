// Canvas C1: small pure helpers. What a piece of code is called, what its file is called, how it is saved.
const KINDS = {
  html: ["Web page", "html"], htm: ["Web page", "html"], svg: ["SVG picture", "svg"], xml: ["XML", "xml"],
  css: ["CSS", "css"], js: ["JavaScript", "js"], javascript: ["JavaScript", "js"], mjs: ["JavaScript", "mjs"],
  jsx: ["React (JSX)", "jsx"], ts: ["TypeScript", "ts"], typescript: ["TypeScript", "ts"], tsx: ["React (TSX)", "tsx"],
  json: ["JSON", "json"], py: ["Python", "py"], python: ["Python", "py"], sql: ["SQL", "sql"],
  sh: ["Shell script", "sh"], bash: ["Shell script", "sh"], powershell: ["PowerShell", "ps1"], ps1: ["PowerShell", "ps1"],
  md: ["Markdown", "md"], markdown: ["Markdown", "md"], yaml: ["YAML", "yaml"], yml: ["YAML", "yml"],
  java: ["Java", "java"], c: ["C", "c"], cpp: ["C++", "cpp"], "c++": ["C++", "cpp"], cs: ["C#", "cs"], "c#": ["C#", "cs"],
  csharp: ["C#", "cs"], go: ["Go", "go"], rust: ["Rust", "rs"], rs: ["Rust", "rs"], php: ["PHP", "php"], ruby: ["Ruby", "rb"],
  kotlin: ["Kotlin", "kt"], swift: ["Swift", "swift"], csv: ["CSV", "csv"],
};

export const kindLabel = (lang) => KINDS[lang]?.[0] || "Text";
const extension = (lang) => KINDS[lang]?.[1] || "txt";

// Which of the editor's colourings fits. null = plain text.
export function colouring(lang) {
  if (["html", "htm", "svg", "xml"].includes(lang)) return "html";
  if (["js", "javascript", "mjs", "jsx", "ts", "typescript", "tsx", "json"].includes(lang)) return "javascript";
  if (lang === "css") return "css";
  if (["py", "python"].includes(lang)) return "python";
  return null;
}

// Can the canvas be shown as a running page?
export const canPreview = (lang) => ["html", "htm", "svg"].includes(lang);

// Can it be run as a Python script? (Canvas C5)
export const canRunPython = (lang) => ["py", "python"].includes(lang);

// A code block without a language, or with one that says nothing: look at the code itself.
export function guessLang(lang, code) {
  const l = String(lang || "").toLowerCase();
  if (l && !["text", "txt", "plaintext", "code"].includes(l)) return l;
  return /^\s*(<!doctype html|<html[\s>])/i.test(code) ? "html" : "text";
}

function decode(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

// A first name for the canvas. The person can change it.
export function titleFor(lang, code) {
  const head = code.slice(0, 4000);
  const tidy = (s) => decode(s).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60).trim();
  if (colouring(lang) === "html") {
    for (const re of [/<title[^>]*>([^<]{1,200})<\/title>/i, /<h1[^>]*>([\s\S]{1,200}?)<\/h1>/i]) {
      const t = tidy(head.match(re)?.[1] || "");
      if (t) return t;
    }
    return kindLabel(lang);
  }
  // A file name in a comment on the first line: "# app.py", "// src/App.jsx", "/* site.css */"
  const named = head.split("\n")[0].match(/^\s*(?:#|\/\/|\/\*|--|<!--)\s*([\w./\\-]{1,80}\.[A-Za-z0-9]{1,5})\b/);
  if (named) return named[1].split(/[\\/]/).pop();
  const fn = head.match(/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|def|class)\s+([A-Za-z_]\w{0,50})/m);
  if (fn) return fn[1];
  return kindLabel(lang) === "Text" ? "Untitled" : `${kindLabel(lang)} code`;
}

// The name of the downloaded file. No character Windows refuses, and never a second extension.
export function fileNameFor(title, lang) {
  const ext = extension(lang);
  let base = String(title || "")
    .replace(/[<>:"/\\|?*]/g, " ")
    .split("").filter((c) => c.charCodeAt(0) > 31).join("")
    .replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 80);
  if (!base || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base = "canvas";
  return base.toLowerCase().endsWith(`.${ext}`) ? base : `${base}.${ext}`;
}

// Canvas C4: a file name a workforce accepts (the endings of boxUpload.js, without PDF). Other kinds are kept as text.
const WORKFORCE_ENDING = /\.(?:txt|md|py|jsx?|tsx?|json|csv|css|html|sql|ya?ml)$/i;
export function workforceNameFor(title, lang) {
  if (WORKFORCE_ENDING.test(title || "")) return title;
  const name = fileNameFor(title, lang);
  return WORKFORCE_ENDING.test(name) ? name : `${name}.txt`;
}

// Half of an emoji (left behind by a cut) can't be stored, and the server would refuse the whole save.
export const storable = (text) => text.replace(/\p{Surrogate}/gu, "\uFFFD").split("\u0000").join("");

const SOURCES = { open: "opened from the chat", you: "you edited", ai: "AI change" };
export function sourceLabel(v) {
  if (v.source === "restore") return (v.note || "went back").replace(/^[BL]/, (c) => c.toLowerCase());
  if (v.source === "ai" && v.note) return `AI change, ${v.note}`; // "AI change, 2 places changed"
  return SOURCES[v.source] || v.source;
}

export function timeLabel(iso, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === now.toDateString() ? time : `${d.toLocaleDateString([], { day: "numeric", month: "short" })}, ${time}`;
}
