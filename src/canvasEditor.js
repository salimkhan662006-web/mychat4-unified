// Canvas C1: the code editor (CodeMirror 6, MIT). Only ever loaded with import(), so people who never open a
// canvas don't download it. It edits text; it never runs it.
import { basicSetup } from "codemirror";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { python } from "@codemirror/lang-python";
import { colouring } from "./canvasKinds";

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

export function makeEditor({ parent, text, lang, readOnly, wrap, onChange, onSave }) {
  const lock = new Compartment();
  const wrapping = new Compartment();
  const locked = (on) => [EditorState.readOnly.of(on), EditorView.editable.of(!on)];
  const now = { readOnly: !!readOnly, wrap: !!wrap };

  const stateOf = (doc) => {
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
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChange(u.state.doc.toString());
        }),
      ],
    });
  };

  const view = new EditorView({ parent, state: stateOf(text) });
  return {
    // A different text (another version). The undo history starts again, so Ctrl+Z never mixes two versions,
    // and a new state doesn't count as typing (no onChange).
    show(next, isReadOnly) {
      now.readOnly = !!isReadOnly;
      view.setState(stateOf(next));
      view.scrollDOM.scrollTop = 0;
    },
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
    destroy: () => view.destroy(),
  };
}
