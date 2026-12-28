// The words of "Check this answer". The backend decides WHICH mark a sentence gets (verify_check.py); the sentences
// live here, so a reopened chat shows today's wording.

/** { label, tone, text } for one checked sentence. */
export function markOf(claim) {
  const proof = Array.isArray(claim?.proof) ? claim.proof : [];
  const backing = proof.filter((p) => p.says === "supports").length;
  switch (claim?.mark) {
    case "backed":
      return { label: `Backed by ${backing} sites`, tone: "good", text: "" };
    case "one":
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
        text: backing ? "The pages don't agree. Read both quotes." : "A cited page says something else.",
      };
    case "unopened":
      return { label: "Page didn't open", tone: "none", text: "The cited page couldn't be read, so there was nothing to compare. Open it from the sources below." };
    default:
      return { label: "Not confirmed", tone: "none", text: "We found no passage in the cited pages that clearly says this. That doesn't make it false. Open the sources to be sure." };
  }
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "Checked 28 Dec 2026, 20:50 · 3 of 4 cited pages opened" */
export function checkedLine(check) {
  const at = new Date(check.at || "");
  const when = Number.isNaN(at.getTime())
    ? "Checked"
    : `Checked ${at.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}`;
  return `${when} · ${check.opened} of ${count(check.tried, "cited page", "cited pages")} opened`;
}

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
