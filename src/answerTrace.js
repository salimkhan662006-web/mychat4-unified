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
  if (p.via === "route") {   // IM-5b: from another file on a pinned route
    return `via route${p.route ? ` “${p.route}”` : ""}${p.from ? ` from ${p.from}` : ""}`;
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
  if (!parts.length) return trace?.map ? "Used the workforce map" : "";
  const files = new Set(parts.map((p) => p.file_id || p.file)).size;
  let head = `Used ${parts.length} ${parts.length === 1 ? "part" : "parts"} from ${files} ${files === 1 ? "file" : "files"}`;
  if (trace?.cited) head += ` · ${trace.cited} cited`;
  return trace?.map ? `${head} · map` : head;
}

// IM-5a step 4: what "Show in graph" lights up. Files in the order the answer used them, each with the
// part numbers and how they got in; the lines that were followed (yours and the AI's).
export function spotlightFrom(trace) {
  const files = new Map();
  const lineIds = new Set();
  const routes = new Map(); // IM-5b: pinned routes the answer followed, id -> name
  for (const p of trace?.parts || []) {
    if (p.via === "route" && p.route_id) routes.set(p.route_id, p.route || "pinned route");
    if (p.line_id) lineIds.add(p.line_id);
    if (!p.file_id) continue;
    const f = files.get(p.file_id) || { id: p.file_id, name: p.file, parts: [], cited: false, ways: new Set() };
    f.parts.push(p.part);
    f.cited = f.cited || !!p.cited;
    f.ways.add(
      p.via === "route" ? `route “${p.route || "pinned route"}”`
      : p.via === "line" ? (p.line_kind === "a" ? "AI line" : "your line")
      : "direct"
    );
    files.set(p.file_id, f);
  }
  for (const f of files.values()) f.parts.sort((a, b) => a - b);
  return { boxId: trace?.box_id || null, files, lineIds, routes, at: Date.now() };
}
