// UP-3: the one Upload button. Decides, in the browser, where each picked file goes:
//   "picture"   the UP-2b picture path (re-encoded to a clean JPEG first)
//   "video"     8 stills taken in this browser (videoStills.js), then the picture path; the video never leaves
//   "document"  POST /upload: the server reads the text (PDF, Word, PowerPoint, Excel, text, code) and keeps nothing
//   "refused"   nothing is uploaded; `reason` says why in plain words
// Pure (no DOM), so it can be tested.
import { isKeyFile, KEY_FILE_REASON } from "./keyFiles";

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // the server's /upload limit
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024; // read on this device only, never uploaded
export const MAX_VIDEO_SECONDS = 600; // 10 minutes (the server checks it too)

const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const PICTURE_ENDINGS = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".jfif"];
const VIDEO_ENDINGS = [".mp4", ".m4v", ".webm", ".mov", ".mkv", ".ogv", ".3gp"];
const OLD_OFFICE = { ".doc": ".docx", ".ppt": ".pptx", ".xls": ".xlsx", ".rtf": ".docx", ".odt": ".docx", ".ods": ".xlsx", ".odp": ".pptx" };
const NEVER = [
  ".zip", ".rar", ".7z", ".tar", ".gz", ".tgz", ".bz2", ".xz", ".exe", ".msi", ".dll", ".apk", ".dmg", ".iso",
  ".bin", ".so", ".class", ".jar", ".pyc", ".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".psd",
];
const KIND_LABEL = { pdf: "PDF", word: "Word", slides: "PowerPoint", sheet: "Excel", code: "code", text: "text" };

export function ending(name) {
  const n = String(name || "").trim().toLowerCase();
  const dot = n.lastIndexOf(".");
  return dot >= 0 && dot < n.length - 1 ? n.slice(dot) : "";
}

export function kindLabel(kind) {
  return KIND_LABEL[kind] || "document";
}

function mb(bytes) {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

// file: anything with { name, type, size } (a File, or a plain object in tests)
export function routeFile(file) {
  const name = file?.name || "";
  const type = String(file?.type || "").toLowerCase();
  const end = ending(name);
  const size = Number(file?.size) || 0;

  // Exodus: first of all, so a file that holds keys never leaves this device
  if (isKeyFile(file?.webkitRelativePath || name)) {
    return { route: "refused", reason: `${name} was not sent: ${KEY_FILE_REASON}.` };
  }
  if (end === ".heic" || end === ".heif" || type === "image/heic" || type === "image/heif") {
    return { route: "refused", reason: `${name || "This picture"} is a HEIC picture, which this browser can't redraw. Save it as JPEG and upload it again.` };
  }
  if (PICTURE_TYPES.includes(type) || (!type && PICTURE_ENDINGS.includes(end))) {
    return { route: "picture" };
  }
  if (type.startsWith("image/")) {
    return { route: "refused", reason: `IsahiriAI can't read ${end || "this kind of"} pictures. Use a JPEG, PNG, WebP or GIF.` };
  }
  if (type.startsWith("video/") || VIDEO_ENDINGS.includes(end)) {
    if (size > MAX_VIDEO_BYTES) {
      return { route: "refused", reason: `${name} is larger than ${mb(MAX_VIDEO_BYTES)}. Use a shorter video.` };
    }
    return { route: "video" };
  }
  if (OLD_OFFICE[end]) {
    return { route: "refused", reason: `IsahiriAI can't read ${end} files. Save it as ${OLD_OFFICE[end]} and upload it again.` };
  }
  if (NEVER.includes(end) || type.startsWith("audio/")) {
    return { route: "refused", reason: `IsahiriAI can't read ${end || "audio"} files.` };
  }
  if (size > MAX_DOCUMENT_BYTES) {
    return { route: "refused", reason: `${name} is too large. The limit for a document is ${mb(MAX_DOCUMENT_BYTES)}.` };
  }
  // PDF, Word, PowerPoint, Excel, text, code and anything else: the server reads it or says plainly why not.
  return { route: "document" };
}

// Is the text of this document readable in the browser, before anything is sent? (PDF and Office files are not.)
export function isPlainText(name) {
  return !/\.(?:pdf|docx|pptx|xlsx|xlsm)$/i.test(String(name || "").trim());
}

// Sorts one pick (or drop, or paste) against what is already attached to the next message.
// Rules (Salim, Dec 21, 2026): up to 2 pictures OR 1 video, plus 1 document. Pictures and video never in incognito.
// Returns { pictures: File[], video: File|null, document: File|null, notes: string[] }.
export function sortPicks(files, { pictures = 0, hasVideo = false, isIncognito = false, maxPictures = 2 } = {}) {
  const out = { pictures: [], video: null, document: null, notes: [] };
  const refused = [];
  const wantPictures = [];
  const wantVideos = [];
  const wantDocs = [];
  for (const f of Array.from(files || [])) {
    const r = routeFile(f);
    if (r.route === "picture") wantPictures.push(f);
    else if (r.route === "video") wantVideos.push(f);
    else if (r.route === "document") wantDocs.push(f);
    else refused.push(r.reason);
  }
  if (refused.length) out.notes.push(refused[0] + (refused.length > 1 ? ` (${refused.length - 1} more file${refused.length > 2 ? "s" : ""} left out too.)` : ""));

  if (isIncognito && (wantPictures.length || wantVideos.length)) {
    out.notes.push("Pictures and videos can't be used in incognito chats.");
  } else {
    if (wantVideos.length) {
      if (hasVideo || pictures > 0 || wantPictures.length) {
        out.notes.push("A message can carry up to 2 pictures or 1 video, not both.");
      }
      if (!hasVideo && pictures === 0) {
        out.video = wantVideos[0];
        if (wantVideos.length > 1) out.notes.push(`One video per message: ${wantVideos[0].name} was used.`);
      }
    }
    if (wantPictures.length && !out.video && !hasVideo) {
      const room = Math.max(maxPictures - pictures, 0);
      out.pictures = wantPictures.slice(0, room);
      if (wantPictures.length > room) {
        out.notes.push(room === 0
          ? `You can attach up to ${maxPictures} pictures to one message.`
          : `Only ${room} more picture${room === 1 ? "" : "s"} fit in this message.`);
      }
    }
  }
  if (wantDocs.length) {
    out.document = wantDocs[0];
    if (wantDocs.length > 1) out.notes.push(`One document at a time: ${wantDocs[0].name} was used.`);
  }
  return out;
}
