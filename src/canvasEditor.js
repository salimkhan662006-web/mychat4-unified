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

const look = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "transparent", color: "#EDE2DE", fontSize: "var(--cv-code-size, 13px)" },
    ".cm-scroller": { fontFamily: "var(--mono, ui-monospace, monospace)", lineHeight: "1.65", overflow: "auto" },
    ".cm-content": { caretColor: "#FF6B6B", padding: "10px 0 40px" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#FF6B6B" },
    ".cm-gutters": { backgroundColor: "#0b0607", color: "#8A7570", border: "none" },
    ".cm-activeLine": { backgroundColor: "rgba(255, 46, 46, 0.06)" },
    ".cm-activeLineGutter": { backgroundColor: "rgba(255, 46, 46, 0.1)", color: "#F2C4BF" },
    "&.cm-focused": { outline: "none" },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "#5a1a1c" },
    ".cm-selectionMatch": { backgroundColor: "rgba(255, 107, 107, 0.18)" },
    ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": { backgroundColor: "rgba(255, 107, 107, 0.25)", outline: "none" },
    ".cm-foldPlaceholder": { backgroundColor: "#2a0f10", border: "none", color: "#F2C4BF" },
    ".cm-panels": { backgroundColor: "#140a0b", color: "#EDE2DE", borderColor: "rgba(255, 46, 46, 0.2)" },
    ".cm-textfield": { backgroundColor: "#0a0505", border: "1px solid rgba(255, 46, 46, 0.3)", color: "#EDE2DE" },
    ".cm-button": { backgroundImage: "none", backgroundColor: "#2a0f10", border: "1px solid rgba(255, 46, 46, 0.35)", color: "#F2C4BF" },
    ".cm-searchMatch": { backgroundColor: "rgba(231, 194, 125, 0.3)" },
    ".cm-searchMatch-selected": { backgroundColor: "rgba(231, 194, 125, 0.6)" },
    ".cm-tooltip": { backgroundColor: "#140a0b", border: "1px solid rgba(255, 46, 46, 0.3)", color: "#EDE2DE" },
    ".cm-tooltip.cv-ask-float": { backgroundColor: "transparent", border: "none" },
    ".cm-changedLine, &.cm-merge-b .cm-changedLine, &.cm-merge-b .cm-inlineChangedLine": { backgroundColor: "rgba(110, 200, 120, 0.13)" },
    "&.cm-merge-b .cm-changedText": { background: "rgba(110, 200, 120, 0.3)" },
    "&.cm-merge-b .cm-changedLineGutter": { background: "#6EC878" },
    ".cm-deletedChunk": { backgroundColor: "rgba(255, 80, 80, 0.12)" },
    "&.cm-merge-b .cm-deletedText, .cm-deletedChunk .cm-deletedText": { background: "rgba(255, 80, 80, 0.3)" },
    "&.cm-merge-b .cm-deletedLineGutter": { background: "#E05050" },
    ".cm-collapsedLines": { background: "#170c0d", color: "#B39A94" },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "#5a1a1c", color: "#fff" },
  },
  { dark: true }
);

const colours = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], color: "#FF8F8A" },
  { tag: [t.tagName, t.angleBracket], color: "#FF9E7A" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "#A9D6A0" },
  { tag: [t.number, t.bool, t.null, t.atom, t.unit, t.color], color: "#E7C27D" },
  { tag: [t.attributeName, t.propertyName], color: "#8FC7E8" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className, t.typeName, t.definition(t.variableName)], color: "#D9B3F0" },
  { tag: [t.comment, t.meta], color: "#9A8580", fontStyle: "italic" },
  { tag: t.invalid, color: "#FF6B6B", textDecoration: "underline" },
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
        look,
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
