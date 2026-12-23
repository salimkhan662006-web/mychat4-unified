// UP-1a: renders an AI reply's markdown as plain React elements.
// No library and no raw HTML: every piece of text is rendered as text, so a reply
// can never inject markup or scripts. Links open only for http(s) and mailto.
// Covers: **bold**, *italic*, ~~strike~~, `code`, [links](https://…), # headings,
// - and 1. lists (nested by indent), > quotes, --- rules, simple | tables |,
// and ``` fenced code blocks with a language badge and a Copy button.
// IM-5a: ⟦n⟧ citation markers from a workforce answer are drawn as small numbers (see answerTrace.js).
// While the reply is still typing out (streaming), an unclosed ** or ` or ```
// is treated as already closed, so the text does not jump when it closes.
import { useMemo, useState, useRef, useEffect, createContext, useContext } from "react";
import { Copy, Check, SquareCode } from "lucide-react";
import Icon from "./Icon";
import { hidePartialMark } from "../answerTrace";
import { OpenInCanvas } from "../canvasContext";

const FENCE = /^\s*(`{3,}|~{3,})\s*([^\s`]*)\s*$/;
const HEADING = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/; // "## C#" keeps its "#"; only " ##" after a space is a closer
const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const UL = /^(\s*)[-*+]\s+(.*)$/;
const OL = /^(\s*)(\d{1,9})[.)]\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const SAFE_LANG = /^[\w+#.-]{1,20}$/;

// ---------- Inline ----------

// One pass finds the earliest inline token. Order inside the regex matters:
// code first (nothing inside code is parsed), then links, bold, strike, italic, escapes.
const INLINE = new RegExp(
  [
    "(`+)([^`]|[^`][\\s\\S]*?[^`])\\1(?!`)", // 1,2 code
    "\\[([^\\]\\n]+)\\]\\(([^)\\s]+)\\)", // 3,4 link
    "\\*\\*(?=\\S)([\\s\\S]*?\\S)\\*\\*", // 5 bold **
    "__(?=\\S)([\\s\\S]*?\\S)__(?!\\w)", // 6 bold __
    "~~(?=\\S)([\\s\\S]*?\\S)~~", // 7 strike
    "(^|[^\\w*])\\*(?=[^\\s*])([^*\\n]*?[^\\s*])\\*(?![\\w*])", // 8,9 italic *
    "(^|[^\\w])_(?=[^\\s_])([^_\\n]*?[^\\s_])_(?!\\w)", // 10,11 italic _
    "\\\\([\\\\`*_{}\\[\\]()#+\\-.!~|>])", // 12 escaped character
    "\u27e6(\\d{1,3})\u27e7", // 13 IM-5a citation marker
  ].join("|")
);

function safeHref(url) {
  return /^(https?:\/\/|mailto:)/i.test(url) ? url : null;
}

function renderInline(text, key = "i") {
  const out = [];
  let rest = text;
  let n = 0;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push(rest);
      break;
    }
    let start = m.index;
    // The italic patterns capture the character in front of the "*" / "_"; keep it as text.
    const lead = m[8] !== undefined && m[9] !== undefined ? m[8] : m[10] !== undefined && m[11] !== undefined ? m[10] : "";
    if (start > 0 || lead) out.push(rest.slice(0, start) + lead);
    const k = `${key}-${n++}`;
    if (m[2] !== undefined) {
      out.push(<code key={k} className="md-code">{m[2].replace(/^ (.*) $/, "$1")}</code>);
    } else if (m[3] !== undefined) {
      const href = safeHref(m[4]);
      out.push(
        href ? (
          <a key={k} className="md-link" href={href} target="_blank" rel="noopener noreferrer nofollow">
            {renderInline(m[3], k)}
          </a>
        ) : (
          <span key={k}>{renderInline(m[3], k)}</span>
        )
      );
    } else if (m[5] !== undefined || m[6] !== undefined) {
      out.push(<strong key={k}>{renderInline(m[5] ?? m[6], k)}</strong>);
    } else if (m[7] !== undefined) {
      out.push(<del key={k}>{renderInline(m[7], k)}</del>);
    } else if (m[9] !== undefined || m[11] !== undefined) {
      out.push(<em key={k}>{renderInline(m[9] ?? m[11], k)}</em>);
    } else if (m[12] !== undefined) {
      out.push(m[12]);
    } else if (m[13] !== undefined) {
      out.push(<Cite key={k} n={Number(m[13])} />);
    }
    rest = rest.slice(start + m[0].length);
  }
  return out;
}

// IM-5a: a citation marker ⟦n⟧ becomes a small number. Only parts listed in this answer's trace are
// drawn; any other marker draws nothing (a saved text without its trace shows no stray symbols).
const CiteContext = createContext(null);

function Cite({ n }) {
  const cites = useContext(CiteContext);
  const p = cites?.get(n);
  if (!p) return null;
  return (
    <sup className="md-cite" title={`${p.file}, part ${p.part}`} aria-label={`Source: ${p.file}, part ${p.part}`}>
      {n}
    </sup>
  );
}

// Text with single line breaks kept (the old bubble showed every "\n" as a break).
function inlineWithBreaks(text, key) {
  const lines = text.split("\n");
  return lines.map((line, i) => (
    <span key={`${key}-l${i}`}>
      {renderInline(line, `${key}-l${i}`)}
      {i < lines.length - 1 && <br />}
    </span>
  ));
}

// ---------- Code block ----------

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers or no permission: fall back to a hidden textarea.
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function CopyButton({ text, label = "Copy", className = "", onCopied }) {
  const [state, setState] = useState("idle"); // idle | done | failed
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function onClick() {
    const ok = await copyText(typeof text === "function" ? text() : text);
    setState(ok ? "done" : "failed");
    if (ok) onCopied?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }

  return (
    <button type="button" className={`md-copy-btn ${state} ${className}`} onClick={onClick} title="Copy to clipboard">
      <Icon icon={state === "done" ? Check : Copy} size={13} />
      <span>{state === "done" ? "Copied" : state === "failed" ? "Copy failed" : label}</span>
    </button>
  );
}

// Canvas C1: opens this code in the canvas. Opening the same block again gives the same canvas.
function CanvasButton({ lang, code, open }) {
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);

  async function onClick() {
    setBusy(true);
    await open(lang, code);
    setBusy(false);
    // The chat gets narrower beside the canvas: keep the block you pressed in view.
    requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "nearest" }));
  }

  return (
    <button ref={ref} type="button" className="md-copy-btn" disabled={busy} onClick={onClick} title="Edit this code beside the chat, with saved versions">
      <Icon icon={SquareCode} size={13} />
      <span>{busy ? "Opening…" : "Open in Canvas"}</span>
    </button>
  );
}

function CodeBlock({ lang, code, streaming }) {
  const open = useContext(OpenInCanvas);
  const badge = lang && SAFE_LANG.test(lang) ? lang.toLowerCase() : "code";
  return (
    <div className="md-codeblock">
      <div className="md-codeblock-head">
        <span className="md-codeblock-lang">{badge}</span>
        <div className="md-block-actions">
          {open && !streaming && code.trim() && <CanvasButton lang={lang} code={code} open={open} />}
          <CopyButton text={code} />
        </div>
      </div>
      <pre className="md-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

// ---------- Blocks ----------

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  // split on "|" but not on an escaped "\|" (no regex lookbehind: older phones lack it)
  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (s[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += s[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isBlockStart(line, next) {
  return (
    FENCE.test(line) ||
    HEADING.test(line) ||
    HR.test(line) ||
    QUOTE.test(line) ||
    UL.test(line) ||
    OL.test(line) ||
    (line.includes("|") && next !== undefined && TABLE_SEP.test(next) && next.includes("-"))
  );
}

// Turns list lines into a tree using their indentation.
function buildList(items) {
  const root = { ordered: items[0].ordered, start: items[0].start, children: [] };
  const stack = [{ indent: items[0].indent, list: root }];
  for (const it of items) {
    while (stack.length > 1 && it.indent < stack[stack.length - 1].indent) stack.pop();
    let top = stack[stack.length - 1];
    const prev = top.list.children[top.list.children.length - 1];
    if (it.indent > top.indent && prev) {
      if (!prev.sub) prev.sub = { ordered: it.ordered, start: it.start, children: [] };
      top = { indent: it.indent, list: prev.sub };
      stack.push(top);
    }
    top.list.children.push({ text: it.text, sub: null });
  }
  return root;
}

function ListView({ list, k }) {
  const Tag = list.ordered ? "ol" : "ul";
  return (
    <Tag className="md-list" start={list.ordered && list.start !== 1 ? list.start : undefined}>
      {list.children.map((c, i) => (
        <li key={`${k}-${i}`}>
          {renderInline(c.text, `${k}-${i}`)}
          {c.sub && <ListView list={c.sub} k={`${k}-${i}s`} />}
        </li>
      ))}
    </Tag>
  );
}

function parseBlocks(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const marker = fence[1];
      const body = [];
      i++;
      let closed = false;
      while (i < lines.length) {
        const t = lines[i].trim();
        if (t.startsWith(marker[0].repeat(marker.length)) && /^(`{3,}|~{3,})$/.test(t)) {
          closed = true;
          i++;
          break;
        }
        body.push(lines[i]);
        i++;
      }
      blocks.push({ type: "code", lang: fence[2] || "", code: body.join("\n"), closed });
      continue;
    }

    const h = HEADING.exec(line);
    if (h) {
      blocks.push({ type: "heading", level: h[1].length, text: h[2] });
      i++;
      continue;
    }

    if (HR.test(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const body = [];
      while (i < lines.length && QUOTE.test(lines[i])) {
        body.push(QUOTE.exec(lines[i])[1]);
        i++;
      }
      blocks.push({ type: "quote", text: body.join("\n") });
      continue;
    }

    if (UL.test(line) || OL.test(line)) {
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        const u = UL.exec(l);
        const o = u ? null : OL.exec(l);
        if (u || o) {
          const indent = (u ? u[1] : o[1]).replace(/\t/g, "    ").length;
          items.push({
            indent,
            ordered: !!o,
            start: o ? parseInt(o[2], 10) : 1,
            text: u ? u[2] : o[3],
          });
          i++;
        } else if (l.trim() && /^\s{2,}\S/.test(l) && items.length) {
          // a wrapped continuation line of the item above
          items[items.length - 1].text += " " + l.trim();
          i++;
        } else {
          break;
        }
      }
      blocks.push({ type: "list", list: buildList(items) });
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const head = splitRow(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      blocks.push({ type: "table", head, rows });
      continue;
    }

    const para = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i], lines[i + 1])) {
      para.push(lines[i]);
      i++;
    }
    blocks.push({ type: "para", text: para.join("\n") });
  }
  return blocks;
}

// While typing out, close a dangling ** or ` in the last text block so the
// bold or code style starts at once instead of flipping when the closer arrives.
function closeDangling(text) {
  const outsideCode = text.replace(/`[^`\n]*`/g, "");
  let t = text;
  if ((outsideCode.match(/\*\*/g) || []).length % 2 === 1) t += "**";
  if ((text.match(/`/g) || []).length % 2 === 1) t += "`";
  return t;
}

function Block({ b, k, streaming, last, tail }) {
  switch (b.type) {
    case "code":
      return <CodeBlock lang={b.lang} code={b.code} streaming={streaming} />;
    case "heading": {
      const text = streaming && last ? closeDangling(b.text) : b.text;
      return (
        <div className={`md-h md-h${Math.min(b.level, 4)}`}>
          {renderInline(text, k)}
          {tail}
        </div>
      );
    }
    case "hr":
      return <hr className="md-hr" />;
    case "quote":
      return <blockquote className="md-quote">{inlineWithBreaks(b.text, k)}</blockquote>;
    case "list":
      return <ListView list={b.list} k={k} />;
    case "table":
      return (
        <div className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {b.head.map((c, j) => (
                  <th key={j}>{renderInline(c, `${k}-h${j}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, ri) => (
                <tr key={ri}>
                  {b.head.map((_, j) => (
                    <td key={j}>{renderInline(r[j] ?? "", `${k}-${ri}-${j}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default: {
      const text = streaming && last ? closeDangling(b.text) : b.text;
      return (
        <p className="md-p">
          {inlineWithBreaks(text, k)}
          {tail}
        </p>
      );
    }
  }
}

// `tail` (the typing cursor) is drawn at the end of the last paragraph or heading,
// or after the last block when that block is a list, table or code.
export default function Markdown({ text, streaming = false, tail = null, cites = null }) {
  const shown = streaming ? hidePartialMark(text || "") : text || "";
  const blocks = useMemo(() => parseBlocks(shown), [shown]);
  const lastType = blocks.length ? blocks[blocks.length - 1].type : null;
  const tailInside = lastType === "para" || lastType === "heading";
  return (
    <CiteContext.Provider value={cites}>
    <div className="md-root">
      {blocks.map((b, idx) => {
        const last = idx === blocks.length - 1;
        return (
          <Block key={idx} b={b} k={`b${idx}`} streaming={streaming} last={last} tail={last && tailInside ? tail : null} />
        );
      })}
      {!tailInside && tail}
    </div>
    </CiteContext.Provider>
  );
}
