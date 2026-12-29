// IM-5b: adding several files to a workforce, one after the other. No React here, so it can be tested.
// The server decides what is stored; this only orders the uploads, waits when it is asked to slow down,
// and collects what was skipped and why. Exodus: files with flagged lines are collected too; they wait for the person.
import { isKeyFile, KEY_FILE_REASON } from "./keyFiles";

export const BOX_FILE_TYPES = [".txt", ".md", ".py", ".js", ".jsx", ".ts", ".tsx", ".json", ".csv", ".css", ".html", ".sql", ".yml", ".yaml", ".pdf"];

export function extOf(name) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : "";
}

// How many more files fit: this workforce and the whole account both have a cap.
export function roomFor(limits) {
  if (!limits) return Infinity;
  const inBox = limits.max_box_files === undefined ? Infinity : limits.max_box_files - limits.used_box_files;
  return Math.max(0, Math.min(inBox, limits.max_files - limits.used_files));
}

// Splits the picked files into { send, skipped: [{ name, reason }] } without uploading anything.
export function planUploads(picked, limits) {
  const send = [];
  const skipped = [];
  const room = roomFor(limits);
  for (const file of picked) {
    if (isKeyFile(file.webkitRelativePath || file.name)) {
      skipped.push({ name: file.name, reason: KEY_FILE_REASON });
    } else if (!BOX_FILE_TYPES.includes(extOf(file.name))) {
      skipped.push({ name: file.name, reason: "this file type isn't supported" });
    } else if (limits && file.size > limits.max_upload_bytes) {
      skipped.push({ name: file.name, reason: `over ${Math.round(limits.max_upload_bytes / (1024 * 1024))} MB` });
    } else if (send.length >= room) {
      skipped.push({ name: file.name, reason: "no room left" });
    } else {
      send.push(file);
    }
  }
  return { send, skipped };
}

const RETRY_WAIT_MS = 10000; // the server counts uploads per minute
const MAX_WAITS = 8;
const MAX_LOST_IN_A_ROW = 3;

// upload(file) resolves, or rejects with an Error that may carry .status (missing = no answer from the server) and
// .flagged ({ flags, count, canHide, reason }: lines that look sensitive; the server stored nothing).
export async function uploadAll(files, { upload, onProgress = () => {}, shouldStop = () => false, wait }) {
  const pause = wait || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const skipped = [];
  const flagged = [];
  let added = 0;
  let lost = 0;
  let stopped = false;
  for (let i = 0; i < files.length; i++) {
    if (stopped || shouldStop()) {
      stopped = true;
      skipped.push({ name: files[i].name, reason: "stopped" });
      continue;
    }
    onProgress(i + 1, files.length, files[i].name);
    for (let tries = 0; ; tries++) {
      try {
        await upload(files[i]);
        added++;
        lost = 0;
        break;
      } catch (err) {
        if (err.status === 429 && tries < MAX_WAITS && !shouldStop()) {
          await pause(RETRY_WAIT_MS);
          continue;
        }
        if (err.flagged) {
          flagged.push({ file: files[i], ...err.flagged });
          lost = 0;
          break;
        }
        skipped.push({ name: files[i].name, reason: err.message });
        lost = err.status ? 0 : lost + 1;
        if (lost >= MAX_LOST_IN_A_ROW) stopped = true; // the connection is gone: don't try 90 more
        break;
      }
    }
  }
  return { added, skipped, flagged };
}
