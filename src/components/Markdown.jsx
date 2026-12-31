// UP-1a: renders an AI reply's markdown as plain React elements.
// No library and no raw HTML: every piece of text is rendered as text, so a reply
// can never inject markup or scripts. Links open only for http(s) and mailto.
// Covers: **bold**, *italic*, ~~strike~~, `code`, [links](https://…), plain addresses, # headings,
// - and 1. lists (nested by indent), > quotes, --- rules, simple | tables |,
// and ``` fenced code blocks with a language badge and a Copy button.
// IM-5a: ⟦n⟧ citation markers from a workforce answer are drawn as small numbers (see answerTrace.js).
// Formulas ($…$, $$…$$, \(…\), \[…\]) are drawn by Formula.jsx; mathText.js tells them from prices.
// While the reply is still typing out (streaming), an unclosed ** or ` or ```
// is treated as already closed, so the text does not jump when it closes.
import { useMemo, useState, useRef, useEffect, createContext, useContext } from "react";
import { Copy, Check, SquareCode } from "lucide-react";
import Icon from "./Icon";
import { hidePartialMark } from "../answerTrace";
import { inlineTokens } from "../inlineText";
import { mathAt, mathBlock, joinMath, hidePartialMath } from "../mathText";
import Formula from "./Formula";
import { isDead } from "../linkMarks";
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

// The rule that finds bold, code, links and so on is in inlineText.js, so the links box under an answer sees
// exactly the links that are drawn here.

// What the links box found out: { streaming, results }, results = Map(address -> result of the check).
const LinkContext = createContext({ streaming: false, results: null });

function Link({ href, written, children }) {
  const { streaming, results } = useContext(LinkContext);
  // An address that is still being typed out would lead to the wrong page.
  if (streaming && written) return <span className="md-link">{children}</span>;
  const dead = isDead(results?.get(href));
  return (
    <a className={`md-link ${dead ? "dead" : ""}`} href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
      {dead && <span className="sr-only"> (not found)</span>}
    </a>
  );
}

function renderInline(text, key = "i", inLink = false) {
  const out = [];
  for (const [n, t] of inlineTokens(text).entries()) {
    const k = `${key}-${n}`;
    const inner = () => renderInline(t.text, k, inLink || t.type === "link");
    if (t.type === "text") out.push(t.text);
    else if (t.type === "code") out.push(<code key={k} className="md-code">{t.text}</code>);
    else if (t.type === "math") out.push(<Formula key={k} tex={t.text} display={t.display} />);
    else if (t.type === "link" && t.href && !inLink) out.push(<Link key={k} href={t.href}>{inner()}</Link>);
    else if (t.type === "link") out.push(<span key={k}>{inner()}</span>);
    else if (t.type === "address") out.push(inLink ? t.text : <Link key={k} href={t.href} written>{t.text}</Link>);
    else if (t.type === "bold") out.push(<strong key={k}>{inner()}</strong>);
    else if (t.type === "strike") out.push(<del key={k}>{inner()}</del>);
    else if (t.type === "italic") out.push(<em key={k}>{inner()}</em>);
    else if (t.type === "cite") out.push(<Cite key={k} n={t.n} />);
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
  const lines = joinMath(text).split("\n");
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
    const math = mathAt(s, i); // $P(A|B)$ is one cell
    if (math) {
      cur += s.slice(i, math.end).replace(/\\\|/g, "|");
      i = math.end - 1;
    } else if (s[i] === "\\" && s[i + 1] === "|") {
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

function isBlockStart(lines, i) {
  const line = lines[i];
  const next = lines[i + 1];
  return (
    mathBlock(lines, i) !== null ||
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

    const math = mathBlock(lines, i);
    if (math) {
      blocks.push({ type: "math", tex: math.tex });
      i = math.end;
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
        const math = items.length && /^\s{2,}/.test(l) ? mathBlock(lines, i) : null; // before "- 3" in it looks like a new item
        if (math) {
          items[items.length - 1].text += ` $$${math.tex.replace(/\n/g, " ")}$$`;
          i = math.end;
          continue;
        }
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
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) {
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
    case "math":
      return <Formula tex={b.tex} display />;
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
export default function Markdown({ text, streaming = false, tail = null, cites = null, linkResults = null }) {
  const shown = streaming ? hidePartialMath(hidePartialMark(text || "")) : text || "";
  const blocks = useMemo(() => parseBlocks(shown), [shown]);
  const links = useMemo(() => ({ streaming, results: linkResults }), [streaming, linkResults]);
  const lastType = blocks.length ? blocks[blocks.length - 1].type : null;
  const tailInside = lastType === "para" || lastType === "heading";
  return (
    <CiteContext.Provider value={cites}>
    <LinkContext.Provider value={links}>
    <div className="md-root">
      {blocks.map((b, idx) => {
        const last = idx === blocks.length - 1;
        return (
          <Block key={idx} b={b} k={`b${idx}`} streaming={streaming} last={last} tail={last && tailInside ? tail : null} />
        );
      })}
      {!tailInside && tail}
    </div>
    </LinkContext.Provider>
    </CiteContext.Provider>
  );
}
