// Canvas C1: the code editor (CodeMirror 6, MIT). Only ever loaded with import(), so people who never open a
// canvas don't download it. It edits text; it never runs it.
import { basicSetup } from "codemirror";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap, showTooltip } from "@codemirror/view";
import { unifiedMergeView } from "@codemirror/merge";
import { indentWithTab } from "@codemirror/commands";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { StyleModule } from "style-mod";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { python } from "@codemirror/lang-python";
import { colouring } from "./canvasKinds";
import { isLightLook } from "./looks";

// SEC-2 part 5: the editor normally writes its look into a <style> tag, which the site's policy (public/_headers,
// style-src) no longer allows. Here the same rules go into a sheet made by our own script, ahead of the screens' CSS.
let editorSheet = null;
let editorLook = [];
StyleModule.mount = (_root, modules) => {
  const wanted = [].concat(modules);
  const next = [...editorLook.filter((m) => !wanted.includes(m)), ...wanted];
  if (editorSheet && next.length === editorLook.length && next.every((m, i) => m === editorLook[i])) return;
  if (!editorSheet) {
    editorSheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [editorSheet, ...document.adoptedStyleSheets];
  }
  editorLook = next;
  editorSheet.replaceSync(next.map((m) => m.getRules()).join("\n"));
};

const LANGUAGES = {
  html: () => html(),
  javascript: () => javascript({ jsx: true, typescript: true }),
  css: () => css(),
  python: () => python(),
};

// `dark` only chooses the editor's own defaults, for the few things that the rules below leave open.
const makeLook = (dark) => EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "transparent", color: "var(--text)", fontSize: "var(--cv-code-size, 13px)" },
    ".cm-scroller": { fontFamily: "var(--mono, ui-monospace, monospace)", lineHeight: "1.65", overflow: "auto" },
    ".cm-content": { caretColor: "var(--accent-soft)", padding: "10px 0 40px" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--accent-soft)" },
    ".cm-gutters": { backgroundColor: "var(--panel)", color: "var(--text-muted)", border: "none" },
    ".cm-activeLine": { backgroundColor: "rgb(var(--accent-rgb) / 0.06)" },
    ".cm-activeLineGutter": { backgroundColor: "rgb(var(--accent-rgb) / 0.1)", color: "var(--accent-ink-strong)" },
    "&.cm-focused": { outline: "none" },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "var(--selected)" },
    ".cm-selectionMatch": { backgroundColor: "rgb(var(--accent-rgb) / 0.18)" },
    ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": { backgroundColor: "rgb(var(--accent-rgb) / 0.25)", outline: "none" },
    ".cm-foldPlaceholder": { backgroundColor: "var(--raised-2)", border: "none", color: "var(--accent-ink-strong)" },
    ".cm-panels": { backgroundColor: "var(--raised)", color: "var(--text)", borderColor: "rgb(var(--accent-rgb) / 0.2)" },
    ".cm-textfield": { backgroundColor: "var(--panel)", border: "1px solid rgb(var(--accent-rgb) / 0.3)", color: "var(--text)" },
    ".cm-button": { backgroundImage: "none", backgroundColor: "var(--raised-2)", border: "1px solid rgb(var(--accent-rgb) / 0.35)", color: "var(--accent-ink-strong)" },
    ".cm-searchMatch": { backgroundColor: "rgb(var(--warn-rgb) / 0.3)" },
    ".cm-searchMatch-selected": { backgroundColor: "rgb(var(--warn-rgb) / 0.6)" },
    ".cm-tooltip": { backgroundColor: "var(--raised)", border: "1px solid rgb(var(--accent-rgb) / 0.3)", color: "var(--text)" },
    ".cm-tooltip.cv-ask-float": { backgroundColor: "transparent", border: "none" },
    ".cm-changedLine, &.cm-merge-b .cm-changedLine, &.cm-merge-b .cm-inlineChangedLine": { backgroundColor: "rgb(var(--good-rgb) / 0.13)" },
    "&.cm-merge-b .cm-changedText": { background: "rgb(var(--good-rgb) / 0.3)" },
    "&.cm-merge-b .cm-changedLineGutter": { background: "var(--good)" },
    ".cm-deletedChunk": { backgroundColor: "rgb(var(--bad-rgb) / 0.12)" },
    "&.cm-merge-b .cm-deletedText, .cm-deletedChunk .cm-deletedText": { background: "rgb(var(--bad-rgb) / 0.3)" },
    "&.cm-merge-b .cm-deletedLineGutter": { background: "var(--bad)" },
    ".cm-collapsedLines": { background: "var(--raised)", color: "var(--text-muted)" },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--selected)", color: "var(--hover-ink)" },
  },
  { dark }
);
const looks = {};
function lookNow() {
  const dark = !isLightLook();
  return (looks[dark] ??= makeLook(dark));
}

const colours = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], color: "var(--accent-ink)" },
  { tag: [t.tagName, t.angleBracket], color: "var(--code-tag)" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "var(--code-string)" },
  { tag: [t.number, t.bool, t.null, t.atom, t.unit, t.color], color: "var(--warn-ink)" },
  { tag: [t.attributeName, t.propertyName], color: "var(--code-name)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className, t.typeName, t.definition(t.variableName)], color: "var(--code-call)" },
  { tag: [t.comment, t.meta], color: "var(--text-muted)", fontStyle: "italic" },
  { tag: t.invalid, color: "var(--accent-soft)", textDecoration: "underline" },
]);

// The selected lines, or null. A selection that ends at the very start of a line doesn't include that line.
// `any` = a part of one line counts too (phones, where selecting a whole line is hard). Without it a double-clicked
// word doesn't count, so the ask box stays away while you just edit.
export function selectedLines(state, any) {
  const { from, to, empty } = state.selection.main;
  if (empty || !state.sliceDoc(from, to).trim()) return null;
  if (!state.sliceDoc(0, from).trim() && !state.sliceDoc(to).trim()) return null; // everything = the whole canvas
  const first = state.doc.lineAt(from);
  let last = state.doc.lineAt(to);
  if (last.from === to && last.number > first.number) last = state.doc.line(last.number - 1);
  if (!any && first.number === last.number && state.sliceDoc(from, to).trim() !== first.text.trim()) return null;
  return { first: first.number, last: last.number };
}

// `askHost` (computers only): an element the app fills with the "Ask about these lines" box. It is held under the
// selection by the editor, which also moves it while you scroll.
export function makeEditor({ parent, text, lang, readOnly, wrap, askHost, onLines, onChange, onSave }) {
  const lock = new Compartment();
  const wrapping = new Compartment();
  const locked = (on) => [EditorState.readOnly.of(on), EditorView.editable.of(!on)];
  const now = { readOnly: !!readOnly, wrap: !!wrap };
  const askTip = () => ({ dom: askHost });
  let told = "null";
  const tellLines = (state) => {
    const lines = selectedLines(state, !askHost);
    if (JSON.stringify(lines) === told) return;
    told = JSON.stringify(lines);
    onLines(lines);
  };

  const stateOf = (doc, before) => {
    const language = LANGUAGES[colouring(lang)];
    return EditorState.create({
      doc,
      extensions: [
        keymap.of([{ key: "Mod-s", preventDefault: true, run: () => (onSave(), true) }, indentWithTab]),
        basicSetup,
        indentUnit.of("  "),
        lookNow(),
        syntaxHighlighting(colours),
        language ? language() : [],
        lock.of(locked(now.readOnly)),
        wrapping.of(now.wrap ? EditorView.lineWrapping : []),
        EditorView.contentAttributes.of({ "aria-label": "Code editor. Press Escape, then Tab, to leave it.", spellcheck: "false", autocapitalize: "off" }),
        before === undefined
          ? []
          : unifiedMergeView({ original: before, mergeControls: false, collapseUnchanged: { margin: 3, minSize: 6 } }),
        askHost
          ? showTooltip.compute(["selection", "doc"], (state) =>
              selectedLines(state, false) ? { pos: state.selection.main.to, above: false, arrow: false, create: askTip } : null)
          : [],
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChange(u.state.doc.toString());
          if (u.docChanged || u.selectionSet) tellLines(u.state);
        }),
      ],
    });
  };

  const view = new EditorView({ parent, state: stateOf(text) });
  // The ask box waits until the mouse button is up, so it isn't in the way while you select.
  const dragOn = () => askHost?.classList.add("waiting");
  const dragOff = () => askHost?.classList.remove("waiting");
  view.contentDOM.addEventListener("mousedown", dragOn);
  window.addEventListener("mouseup", dragOff);
  return {
    // A different text (another version). The undo history starts again, so Ctrl+Z never mixes two versions,
    // and a new state doesn't count as typing (no onChange).
    // With `before`, the differences from that text are marked and the unchanged parts are folded.
    show(next, isReadOnly, before) {
      now.readOnly = !!isReadOnly;
      view.setState(stateOf(next, before));
      tellLines(view.state);
      view.scrollDOM.scrollTop = 0;
    },
    lock(on) {
      if (now.readOnly === !!on) return;
      now.readOnly = !!on;
      view.dispatch({ effects: lock.reconfigure(locked(now.readOnly)) });
    },
    dropLines: () => view.dispatch({ selection: { anchor: view.state.selection.main.head } }),
    wrap(on) {
      now.wrap = !!on;
      view.dispatch({ effects: wrapping.reconfigure(on ? EditorView.lineWrapping : []) });
    },
    goTo(line) {
      const at = view.state.doc.line(Math.max(1, Math.min(line, view.state.doc.lines)));
      view.dispatch({ selection: { anchor: at.from }, effects: EditorView.scrollIntoView(at.from, { y: "center" }) });
      view.focus();
    },
    focus: () => view.focus(),
    destroy() {
      window.removeEventListener("mouseup", dragOff);
      view.destroy();
    },
  };
}
