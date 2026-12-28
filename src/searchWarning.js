// The words of the warning on a web-search answer. The backend decides WHICH warning (search_check.py); the
// sentences live here, so a reopened chat shows today's wording.

/** "2026-12-27" -> "27 Dec 2026"; "" for anything that isn't a date. */
export function dayText(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** { title, text, strong } or null. strong = the sources contradict each other or nothing has happened yet. */
export function warningText(w) {
  const day = dayText(w?.newest);
  switch (w?.kind) {
    case "conflict":
      return { strong: true, title: "Older sources conflict with newer news", text: "Trust the newer sources, and check them for the latest." };
    case "disagree":
      return { strong: true, title: "The sources disagree", text: "Their dates don't settle which one is right. Open them before you rely on this." };
    case "forecast":
      return { strong: true, title: "Only forecasts found", text: "These pages say what was expected, not what really happened." };
    case "old":
      return { strong: false, title: "This may be outdated", text: `The newest source is from ${day}. Things may have changed since.` };
    case "undated":
      return { strong: false, title: "This may be outdated", text: "None of these sources shows a date, so we can't tell how fresh they are." };
    case "unchecked":
      return { strong: false, title: "Not checked against this week's news", text: "The news lookup wasn't available, so newer reports may be missing." };
    default:
      return null;
  }
}
