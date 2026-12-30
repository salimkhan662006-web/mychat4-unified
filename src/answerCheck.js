// The words of "Check this answer". The backend decides WHICH mark a sentence gets (verify_check.py); the sentences
// live here, so a reopened chat shows today's wording.

export const list = (value) => (Array.isArray(value) ? value : []);

/** The facts of a sentence, each with its quotes: [{ text, proof }]. A check saved before the facts came has one part without a text. */
export function partsOf(claim) {
  const facts = list(claim?.facts).map((f) => ({ text: String(f?.text || ""), proof: list(f?.proof) }));
  return facts.length ? facts : [{ text: "", proof: list(claim?.proof) }];
}

/** Are the facts worth showing one by one? Not for a sentence that is one fact, or when nothing was found at all. */
export function showsParts(claim) {
  const parts = partsOf(claim);
  return parts.some((p) => p.proof.length) && (parts.length > 1 || Boolean(claim?.rest));
}

const backs = (part) => part.proof.filter((p) => p.says === "supports").length;

/** { label, tone, text } for one checked sentence. */
export function markOf(claim) {
  const parts = partsOf(claim);
  const backing = Math.min(...parts.map(backs));
  switch (claim?.mark) {
    case "backed":
      return parts.length > 1
        ? { label: "Backed by 2 or more sites", tone: "good", text: "Every part of this sentence is backed by at least 2 sites." }
        : { label: `Backed by ${backing} sites`, tone: "good", text: "" };
    case "partly":
      return {
        label: "Partly confirmed",
        tone: "care",
        text: claim.rest
          ? "The parts above don't cover the whole sentence. The rest is not confirmed."
          : "The parts without a quote are not confirmed. That doesn't make them false.",
      };
    case "one":
      if (parts.length > 1) return { label: "One source", tone: "care", text: "Every part was found, but at least one of them rests on a single page or report." };
      return {
        label: "One source",
        tone: "care",
        text: backing > 1
          ? "These pages belong to one site or carry the same report, so they count as one source."
          : "Only one page says this.",
      };
    case "contradicted":
      return {
        label: "Contradicted",
        tone: "bad",
        text: parts.some((p) => backs(p) && backs(p) < p.proof.length) ? "The pages don't agree. Read both quotes." : "A cited page says something else.",
      };
    case "unopened":
      return { label: "Page didn't open", tone: "none", text: "The cited page couldn't be read, so there was nothing to compare. Open it from the sources below." };
    default:
      return { label: "Not confirmed", tone: "none", text: "We found no passage in the cited pages that clearly says this. That doesn't make it false. Open the sources to be sure." };
  }
}

export const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "Checked 28 Dec 2026, 20:50" */
export function checkedAt(check) {
  const at = new Date(check.at || "");
  if (Number.isNaN(at.getTime())) return "Checked";
  return `Checked ${at.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}`;
}

/** "Checked 28 Dec 2026, 20:50 · 3 of 4 cited pages opened" */
export function checkedLine(check) {
  return `${checkedAt(check)} · ${check.opened} of ${count(check.tried, "cited page", "cited pages")} opened`;
}

const AI_NAMES = { qwen4: "Qwen4 35B", groq: "GPT-OSS 120B" };

/** Who compared: " (Qwen4 35B)", or "" for a check that doesn't say it. */
export const comparedBy = (check) => (Object.hasOwn(AI_NAMES, check?.by || "") ? ` (${AI_NAMES[check.by]})` : "");

/** What the check did not cover, or "". */
export function notCovered(check) {
  const parts = [];
  if (check.uncited > 0) parts.push(`${count(check.uncited, "sentence names", "sentences name")} no source, so there was nothing to compare.`);
  if (check.left_out > 0) parts.push(`${count(check.left_out, "more sentence was", "more sentences were")} not checked, because one check covers 8.`);
  return parts.join(" ");
}

/** Does the answer name at least one of its sources? Without that there is nothing to check. */
export function namesASource(text, sources) {
  return [...String(text || "").matchAll(/\[(\d{1,2})\]/g)].some((m) => Number(m[1]) >= 1 && Number(m[1]) <= (sources?.length || 0));
}

/** A saved check, or null when it doesn't look like one. */
export function checkFrom(value) {
  return value && typeof value === "object" && Array.isArray(value.claims) ? value : null;
}
