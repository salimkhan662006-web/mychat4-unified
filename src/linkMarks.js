// The words of the links box. The server decides WHICH mark a link gets (link_check.py); the sentences live here.

export const MAX_AT_ONCE = 10; // the server checks this many links in one go

/** Nothing to open: the page or the whole site doesn't exist. */
export const isDead = (result) => result?.mark === "gone" || result?.mark === "no_site";

const WHY = {
  blocked: "The site doesn\u2019t show its pages to automatic visitors. Open it yourself to see.",
  always: "This site shows the same page for every address, so we can\u2019t tell if this one is real. Open it yourself to see.",
  slow: "The site took too long to answer.",
  fault: "The site didn\u2019t answer properly. It may be down for the moment.",
  not_web: "This is not a public web address, so we didn\u2019t open it.",
  private: "This address seems to hold an email address or a key, so we didn\u2019t open it.",
};

const titled = (result) => (result.title ? `Page title: \u201c${result.title}\u201d` : "");

/** { label, tone, text } for one checked link. */
export function linkMark(result) {
  switch (result?.mark) {
    case "opens":
      return { label: "Page opens", tone: "good", text: titled(result) || (result.file ? "It is a file, not a web page." : "The page exists, but we got no title from it.") };
    case "moved":
      return result.front
        ? { label: "Goes to the front page", tone: "care", text: "You would land on the front page of the site, so the page itself is probably gone." }
        : { label: "Goes to another site", tone: "care", text: `You would land on ${result.to}. ${titled(result)}`.trim() };
    case "gone":
      return { label: "Page not found", tone: "bad", text: "The site exists, but it says that this page doesn\u2019t." };
    case "no_site":
      return { label: "Site not found", tone: "bad", text: "There is no website at this address." };
    default:
      return { label: "Couldn\u2019t tell", tone: "none", text: WHY[result?.why] || WHY.fault };
  }
}

/** { site, rest } of an address: the real site, and what follows it. */
export function addressParts(url) {
  try {
    const u = new URL(url);
    const rest = (u.pathname + u.search + u.hash).replace(/^\/$/, "");
    return { site: u.hostname.replace(/^www\./, ""), rest: rest.length > 120 ? `${rest.slice(0, 119)}\u2026` : rest };
  } catch {
    return { site: url.slice(0, 120), rest: "" };
  }
}

/** For "is this the link the person typed?": https://www.a.org/x/ and a.org/x are the same. */
export function linkKey(url) {
  return url.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/\/+$/, "").toLowerCase();
}

/** "2 open, 1 not found": the count in the head of the links box. */
export function linkCount(results) {
  const n = { good: 0, care: 0, bad: 0, none: 0 };
  for (const r of results) n[linkMark(r).tone] += 1;
  return [n.good && `${n.good} open`, n.bad && `${n.bad} not found`, n.care && `${n.care} moved`, n.none && `${n.none} unclear`].filter(Boolean).join(", ");
}
