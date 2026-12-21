// IM-5a: the answer trace. A workforce answer comes back with the list of file parts the AI was given
// (never their text) and small markers in the text, ⟦1⟧, where a sentence cites part 1.
// The server only keeps a marker when that part was really sent. That proves the part exists and was
// given to the AI; it does not prove the sentence is true. The list under the answer says so.

export const MARK = /\u27e6(\d{1,3})\u27e7/g;

// Plain text without markers: for Copy, for "Suggest note" and for anything that leaves the screen.
export function stripMarks(text) {
  return String(text || "").replace(/\s?\u27e6\d{1,3}\u27e7/g, "");
}

// While the reply types out, a half-typed marker ("⟦1") is hidden until it is complete.
export function hidePartialMark(text) {
  return String(text || "").replace(/\u27e6\d{0,3}$/, "");
}

const VIA_TEXT = {
  match: "matched your words",
  named: "you named this file",
  opening: "the opening of the file",
};

export function howItGotIn(p) {
  if (p.via === "line") {
    const from = p.from ? ` from ${p.from}` : "";
    return p.line_kind === "a" ? `followed an AI line${from}` : `followed your line${from}`;
  }
  return VIA_TEXT[p.via] || "matched your words";
}

// n -> the part, for the citation markers' hover text.
export function citeMap(trace) {
  const map = new Map();
  for (const p of trace?.parts || []) map.set(p.n, p);
  return map;
}

export function traceSummary(trace) {
  const parts = trace?.parts || [];
  const files = new Set(parts.map((p) => p.file_id || p.file)).size;
  const head = `Used ${parts.length} ${parts.length === 1 ? "part" : "parts"} from ${files} ${files === 1 ? "file" : "files"}`;
  return trace?.cited ? `${head} · ${trace.cited} cited` : head;
}
