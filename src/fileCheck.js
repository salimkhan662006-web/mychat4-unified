// Exodus step 4: the words of the two checks against real files. The backend decides which mark a sentence gets
// (code_check.py); the sentences live here, so a reopened chat shows today's wording.
import { checkedAt, comparedBy, count, list, partsOf } from "./answerCheck";
import { baseName } from "./repoPick";

const NO_LINES = /\.(pdf|docx?|pptx?|xlsx?)$/i; // files whose own pages have no line numbers
const PROSE = /\.(md|markdown|txt|rst|csv|pdf|docx?|pptx?|xlsx?)$/i;

const lines = (first, last) => (last > first ? `lines ${first} to ${last}` : `line ${first}`);

/** "limits.py, line 42" */
export const placeOf = (p) => (NO_LINES.test(p.file) ? baseName(p.file) : `${baseName(p.file)}, ${lines(p.line, p.last)}`);

/** The quoted lines with their numbers: [[42, "MOST = 50"]]; null instead of a number where the file has none. */
export const quoteLines = (p) => String(p.quote || "").split("\n").map((text, i) => [NO_LINES.test(p.file) ? null : p.line + i, text]);

/** What stands under a quote. */
export function aboutProof(p) {
  if (p.edited) return `From your own version of ${p.file}, edited in IsahiriAI. GitHub may hold another text.`;
  return `This text is in ${p.file}, exactly as shown${p.sha ? ` (version ${p.sha} of the file)` : ""}.`;
}

/** { label, tone, text } for one checked sentence. */
export function fileMark(claim) {
  const proof = partsOf(claim).flatMap((part) => part.proof);
  const where = (says) => {
    const places = [...new Set(proof.filter((p) => p.says === says).map(placeOf))];
    return places.length === 1 ? ` · ${places[0]}` : places.length ? ` · ${places.length} places` : "";
  };
  switch (claim?.mark) {
    case "backed":
      return { label: `Backed${where("supports")}`, tone: "good", text: "" };
    case "partly":
      return {
        label: "Partly confirmed",
        tone: "care",
        text: claim.rest ? "The parts above don't cover the whole sentence. The rest is not confirmed." : "The parts without a line are not confirmed. That doesn't make them false.",
      };
    case "contradicted": {
      const other = proof.find((p) => p.says === "contradicts");
      return { label: `The ${other && PROSE.test(other.file) ? "file" : "code"} says something else${where("contradicts")}`, tone: "bad", text: "" };
    }
    default:
      return {
        label: "Not confirmed",
        tone: "none",
        text: "No line we compared shows this. That doesn't make it false. Files you left out, files waiting for your approval and hidden lines were not looked at, and the answer may be there.",
      };
  }
}

/** "Checked 30 Dec 2026, 22:40 · you/backend · 3 files compared" */
export const fileCheckLine = (check) => [checkedAt(check), check.repo, `${count(check.files, "file", "files")} compared`].filter(Boolean).join(" · ");

export const fileCheckLeftOut = (check) => (check.left_out > 0 ? `${count(check.left_out, "more sentence was", "more sentences were")} not checked, because one check covers 12.` : "");

export const fileCheckNote = (check) => `“Backed” means the line is really there and an AI${comparedBy(check)} read it as saying the same. The AI can be wrong, so look at the line.`;

/** Can this message be checked against files? Not when it only tells about a pull request. */
export const usesFiles = (m) => Boolean(m.trace?.box_id && m.trace.parts?.length && !m.sent);

// ------------------------------------------------------------------ a change against its description

const MARKS = {
  matches: (s) => ({ label: s.line ? `Matches line ${s.line}` : "Matches", tone: "good" }),
  differs: () => ({ label: "Doesn't match", tone: "bad" }),
};

const spot = (m) => `${m.last > m.first ? `${m.first} to ${m.last}` : m.first}${m.gone ? " (taken out)" : ""}`;

/** The changes nobody mentioned: "line 88", "lines 5 to 9, 12 and 3 more". */
export function missedText(missed) {
  const shown = missed.slice(0, 4).map(spot);
  const more = missed.length - shown.length;
  const word = missed.length === 1 && !(missed[0].last > missed[0].first) ? "line" : "lines";
  return `${word} ${shown.join(", ")}${more ? ` and ${more} more` : ""}`;
}

/** What the card says about the description of one file:
 *  { rows: [{ text, mark?: { label, tone } }], hint, missed: null | [] } ; null when there is nothing to show. */
export function describedChange(item) {
  const check = item.check;
  if (item.edited) return item.note ? { rows: [{ text: item.note, mark: { label: "You edited this", tone: "none" } }], hint: "The AI described its own text, not yours, so its marks are gone.", missed: null } : null;
  if (!check) return null;
  if (check.none || !Array.isArray(check.sentences)) {
    const why = check.none === "big" ? "This change is too large for the check." : "The check didn't answer in time.";
    return { rows: [{ text: item.note || "The AI's description", mark: { label: "Not compared", tone: "none" } }], hint: `${why} Read the lines yourself before you approve.`, missed: null };
  }
  return {
    rows: check.sentences.map((s) => ({ text: s.text, mark: (MARKS[s.mark] || (() => ({ label: "Can't be seen in the lines", tone: "none" })))(s) })),
    hint: "",
    missed: list(check.missed),
  };
}

/** Should the person look twice at this file? */
export const doubtful = (item) => !item.edited && Boolean(item.check) && (Boolean(item.check.none) || list(item.check.missed).length > 0 || list(item.check.sentences).some((s) => s.mark !== "matches"));
