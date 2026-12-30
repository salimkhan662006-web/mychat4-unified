// Exodus step 2: the file list of a connected repository. Pure (no React, no network), so it can be tested.
// The server decides what may be copied; this only sorts, counts and sends the approved files in small groups.

export const baseName = (path) => String(path).slice(String(path).lastIndexOf("/") + 1);
export const folderOf = (path) => String(path).slice(0, Math.max(0, String(path).lastIndexOf("/")));

// Files the person can tick: new ones, clutter, and approved ones that have a newer version on GitHub.
export const canPick = (f) => f.state === "new" || f.state === "clutter" || f.state === "changed";
export const startsTicked = (f) => f.state === "new" || f.state === "changed";

export const STATE_TEXT = {
  new: "new",
  clutter: "usually clutter",
  changed: "newer on GitHub",
  seen: "the AI can see it",
  edited: "changed here, kept as it is",
  taken: "you uploaded a file with this name",
};

// [{ folder, files }] in the order of the list, files of the top folder first.
export function byFolder(files) {
  const groups = new Map();
  for (const f of files) {
    const folder = folderOf(f.path);
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(f);
  }
  return [...groups].map(([folder, list]) => ({ folder, files: list })).sort((a, b) => a.folder.localeCompare(b.folder));
}

const KEPT = [
  ["key", "file that holds keys", "files that hold keys"],
  ["rule", "left out by your rules", "left out by your rules"],
  ["name", "with a name that looks private or is too long", "with names that look private or are too long"],
  ["type", "of a type the AI can't read", "of types the AI can't read"],
  ["big", "too large", "too large"],
  ["empty", "empty", "empty"],
];

// [{ kind, text, paths, more }] for "Kept away from the AI"
export function keptAway(never) {
  return KEPT.filter(([k]) => never?.[k]?.count).map(([kind, one, many]) => {
    const { count, paths } = never[kind];
    return { kind, text: `${count} ${count === 1 ? one : many}`, paths, more: count - paths.length };
  });
}

const GROUP = 10; // the server takes up to 10 files in one request
const WAIT_MS = 10000;
const MAX_WAITS = 8;

// copy(paths) resolves to { results: [{ path, status, flags, flag_count, can_hide, reason, full }] }.
// Resolves to { done, donePaths, flagged, skipped, error }. A stop, a full account or an error ends it; what is done stays done.
export async function copyAll(paths, { copy, onProgress = () => {}, shouldStop = () => false, wait }) {
  const pause = wait || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const out = { done: 0, donePaths: [], flagged: [], skipped: [], error: null, stopped: false };
  let left = [...paths];
  let waits = 0;
  while (left.length) {
    if (shouldStop()) {
      out.stopped = true;
      break;
    }
    const now = left.slice(0, GROUP);
    onProgress(paths.length - left.length, paths.length);
    let results;
    try {
      ({ results } = await copy(now));
    } catch (err) {
      if (err.status === 429 && waits++ < MAX_WAITS && !shouldStop()) {
        await pause(WAIT_MS);
        continue;
      }
      out.error = err;
      break;
    }
    const later = new Set();
    let full = false;
    for (const r of results) {
      if (r.status === "later") later.add(r.path);
      else if (r.status === "flagged") out.flagged.push({ name: r.path, flags: r.flags, count: r.flag_count, canHide: r.can_hide === true, reason: r.reason });
      else if (r.status === "refused") {
        out.skipped.push({ name: r.path, reason: r.reason });
        full = full || r.full === true;
      } else {
        out.done++;
        out.donePaths.push(r.path);
      }
    }
    if (later.size === now.length) {
      out.error = new Error("GitHub is very slow right now. Please try again in a few minutes.");
      break;
    }
    left = [...left.slice(now.length), ...now.filter((p) => later.has(p))];
    if (full) break; // the reason is in skipped; asking for the rest would only repeat it
  }
  return out;
}
