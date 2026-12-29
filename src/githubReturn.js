// Exodus step 2: coming back from GitHub (/github-connected?code=...&state=...). main.jsx loads this file FIRST: the code is
// taken out of the address before anything else (the login, a counter, the browser's history) can read or keep it.
const PATH = "/github-connected";
const KEY = "exodus:box"; // the workforce the person started from; only in this tab

let waiting = null;
if (window.location.pathname === PATH) {
  const q = new URLSearchParams(window.location.search);
  waiting = { code: q.get("code"), state: q.get("state"), chosen: q.has("setup_action"), error: q.get("error") };
  window.history.replaceState(null, "", "/");
}

export function rememberBox(boxId) {
  try {
    sessionStorage.setItem(KEY, boxId);
  } catch {
    // no storage: the person opens the workforce again by hand
  }
}

// { boxId, code, state, chosen, error } once, or null. chosen = back from GitHub's page where repositories are picked.
export function takeGithubReturn() {
  if (!waiting) return null;
  const back = { ...waiting, boxId: null };
  waiting = null;
  try {
    back.boxId = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {
    // see above
  }
  return back;
}
