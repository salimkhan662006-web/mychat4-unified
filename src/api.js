// Unified API layer for MyChat4 — chat + document agent in one app.
// No API keys live here. Everything goes through our secure backend.
// Conversation/history endpoints require a logged-in user, so we
// attach the current Supabase session token to every request that
// needs it.

import { supabase } from "./supabaseClient";
import { stripMarks } from "./answerTrace";

const BACKEND_URL = "https://api.isahiriai.in";

/**
 * Returns headers with the current user's auth token attached, if
 * they're logged in. Chat/document endpoints work without a token too
 * (anonymous/incognito use), but history endpoints require one — the
 * backend will reject those with 401 if missing.
 */
async function authHeaders(extra = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const headers = { ...extra };
  if (session?.access_token) {
    headers["Authorization"] = `Bearer ${session.access_token}`;
  }
  return headers;
}

// SEC-2: what a person reads when the server can't be reached, or answers with something that isn't ours (an error page).
const NO_CONNECTION = "The app can't reach the server. Check your connection and try again in a moment.";
const NO_PROPER_ANSWER = "The server didn't answer properly. Please try again in a moment.";

/** fetch, but a lost connection gives a sentence instead of the browser's "Failed to fetch". It has no err.status. */
async function send(url, options) {
  try {
    return await fetch(url, options);
  } catch (err) {
    if (err?.name === "AbortError") throw err; // the Stop button
    throw new Error(NO_CONNECTION, { cause: err });
  }
}

/**
 * Reads a failed response and returns just the human-readable message.
 * The backend sends errors as {"detail": "..."}; we show the text, not the JSON.
 */
async function readErrorDetail(res) {
  const raw = await res.text();
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed.detail === "string") return parsed.detail;
    if (Array.isArray(parsed.detail)) return "Your request was not valid. Please check it and try again.";
  } catch {
    // not JSON: an error page or a bare "Internal Server Error"
  }
  return NO_PROPER_ANSWER;
}

// Exodus step 5: { id, chat } of a receipt, as every request that reaches an AI sends it. The id is made here, so the
// receipt is found after Stop. Without a chat it is not saved.
const receiptFields = ({ id, chat } = {}) => ({ ...(id ? { receipt_id: id } : {}), ...(chat ? { conversation_id: chat } : {}) });

/** SEC-2: the error for a failed response: the server's own sentence, with the status in err.status, never in the text. */
async function failed(res) {
  const receipt = await res.clone().json().then((d) => d?.receipt, () => null); // Exodus step 5: who got the text although no answer came
  return Object.assign(new Error(await readErrorDetail(res)), { status: res.status, ...(receipt?.rounds ? { receipt } : {}) });
}

/**
 * Sends a chat message and returns the AI's reply plus which provider
 * answered. Works whether or not the user is logged in.
 */
export async function sendMessage(history, newMessage, boxId = null, model = null, thinking = null, signal = null, imageIds = null, video = null, askMap = false, focusFiles = [], mayAsk = false, showThinking = false, change = {}, receipt = {}, onStep = () => {}) {
  // Only real conversation turns go to the AI: skip document cards, generated-file
  // cards, and the app's own greeting/status messages (isGreeting).
  const formattedHistory = history
    .filter((m) => (m.type === "text" || m.type === "search-card") && !m.isGreeting)
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: stripMarks(m.content), // IM-5a: citation markers are for the screen only
    }));

  const res = await send(`${BACKEND_URL}/chat`, {
    method: "POST",
    ...(signal ? { signal } : {}), // UP-1a: the Stop button aborts the wait (the server still finishes)
    headers: await authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
      history: formattedHistory.slice(-20), // the server only reads the last 20 anyway; keeps requests small
      message: newMessage,
      live: true, // the server says what happens while the answer is made; an older one answers in one piece
      ...(boxId ? { box_id: boxId } : {}),
      ...(model && model !== "auto" ? { model } : {}),
      ...(thinking && thinking !== "low" ? { thinking } : {}), // UP-2a: low is the default, so it is not sent
      ...(showThinking ? { show_thinking: true } : {}), // the reply then holds what the model wrote before its answer
      ...(imageIds && imageIds.length ? { image_ids: imageIds } : {}), // UP-2b: ids only; the pictures were uploaded first
      // UP-3: the ids are the stills of ONE video: only its length and where each still was taken (never the video)
      ...(video && imageIds && imageIds.length ? { video: { seconds: video.seconds, at: video.at } } : {}),
      // IM-5a: "Ask about this map": the workforce map goes with this one message
      ...(askMap && boxId ? { ask_map: true } : {}),
      // Exodus 2c: files the person just approved for this message come first in what the AI reads
      // Exodus 2d: the AI gets the names of files that wait for approval and may answer { need } instead of a reply
      ...(mayAsk && boxId ? { may_ask: true } : {}),
      // Exodus step 3: the AI may answer { change } when the person asks for a change to the connected repository
      ...(boxId && !change.refused ? { may_change: true } : {}),
      ...(boxId && change.agreed?.length ? { change_files: change.agreed } : {}), // 3b: the person said yes to changing these
      ...(focusFiles.length && boxId ? { focus_files: focusFiles } : {}),
      // Exodus step 5: the receipt's id is made here, so it can be found after Stop. Without a chat it is not saved (incognito).
      ...(receipt.id ? { receipt_id: receipt.id } : {}),
      ...(receipt.chat ? { conversation_id: receipt.chat } : {}),
    }),
  });

  if (!res.ok) {
    throw await failed(res);
  }

  if (res.headers.get("content-type")?.includes("ndjson")) {
    const end = await readSteps(res, onStep);
    if (end.type === "error") throw Object.assign(new Error(end.detail), { status: end.status, ...(end.receipt?.rounds ? { receipt: end.receipt } : {}) });
    return end.data;
  }
  return res.json(); // { reply, provider, structure, trial_left, thinking, thinking_note, images, images_note, stills, trace, thoughts, receipt } or { need: { files, near, commit, full_name }, trial_left } or { change: { paths, title, task, full_name }, provider, trial_left }
}

/**
 * UP-2b: uploads ONE prepared picture (a clean JPEG made in the browser, see pictureEncode.js).
 * The server holds it in memory for 10 minutes and answers with an id for /chat. No file name is sent.
 */
export async function uploadPicture(blob) {
  const formData = new FormData();
  formData.append("file", blob, "picture.jpg");
  const res = await send(`${BACKEND_URL}/vision/upload`, {
    method: "POST",
    headers: await authHeaders(),
    body: formData,
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json(); // { image_id, bytes, expires_in }
}

/** UP-2b: drops a picture the person removed before sending. Never throws. */
export async function dropPicture(imageId) {
  try {
    await send(`${BACKEND_URL}/vision/${encodeURIComponent(imageId)}`, {
      method: "DELETE",
      headers: await authHeaders(),
    });
  } catch {
    // it expires by itself after 10 minutes anyway
  }
}

/**
 * Uploads a document and returns its text (UP-3: PDF, Word, PowerPoint, Excel, text and code).
 * The server reads it and keeps nothing.
 */
export async function uploadDocument(file) {
  const formData = new FormData();
  formData.append("file", file);

  const res = await send(`${BACKEND_URL}/upload`, {
    method: "POST",
    headers: await authHeaders(),
    body: formData,
  });

  if (!res.ok) {
    throw await failed(res);
  }

  return res.json(); // { text, truncated, kind: pdf | word | slides | sheet | code | text }
}

/**
 * Runs a specific task against previously uploaded document text.
 */
export async function runAgentTask(docText, task, priorContext = null, receipt = {}) {
  const res = await send(`${BACKEND_URL}/agent`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ doc_text: docText, task, prior_context: priorContext, ...receiptFields(receipt) }),
  });

  if (!res.ok) {
    throw await failed(res);
  }

  return res.json(); // { result, provider, receipt }
}

// ---------------------------------------------------------------
// Conversation history — all require login
// ---------------------------------------------------------------
export async function createConversation(title = "New chat", boxId = null){
  const res = await send(`${BACKEND_URL}/conversations`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ title, ...(boxId ? { box_id: boxId } : {}) }),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

export async function listConversations() {
  const res = await send(`${BACKEND_URL}/conversations`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

export async function getConversationMessages(conversationId) {
  const res = await send(`${BACKEND_URL}/conversations/${conversationId}/messages`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

export async function updateConversation(conversationId, updates) {
  const res = await send(`${BACKEND_URL}/conversations/${conversationId}`, {
    method: "PATCH",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(updates),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

export async function deleteConversation(conversationId) {
  const res = await send(`${BACKEND_URL}/conversations/${conversationId}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

export async function saveMessage(conversationId, role, content, isPinnedRef = false, meta = null) {
  const res = await send(`${BACKEND_URL}/messages`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      conversation_id: conversationId,
      role,
      content,
      is_pinned_ref: isPinnedRef,
      ...(meta ? { meta } : {}),
    }),
  });
  if (!res.ok) {
    const err = await failed(res);
    if ([403, 409].includes(res.status)) err.full = err.message; // SEC-2: no room left: the person must see this, in plain words
    throw err;
  }
  return res.json();
}

export async function togglePinMessage(messageId) {
  const res = await send(`${BACKEND_URL}/messages/${messageId}/pin`, {
    method: "PATCH",
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

// ---------------------------------------------------------------
// Usage + rate limits — both require login now
// ---------------------------------------------------------------
export async function getUsage() {
  const res = await send(`${BACKEND_URL}/usage`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

export async function getRateLimits() {
  const res = await send(`${BACKEND_URL}/rate-limits`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

// ---------------------------------------------------------------
// Account management
// ---------------------------------------------------------------
export async function getAccountSummary() {
  const res = await send(`${BACKEND_URL}/account/summary`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

export async function resetAccountData() {
  const res = await send(`${BACKEND_URL}/account/reset-data`, {
    method: "POST",
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  // Tell the app so it can clear the open chat and detach its box.
  window.dispatchEvent(new Event("mychat4:data-reset"));
  return res.json();
}

export async function requestAccountDeletion() {
  const res = await send(`${BACKEND_URL}/account/request-deletion`, {
    method: "POST",
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

export async function confirmAccountDeletion(token) {
  const res = await send(`${BACKEND_URL}/account/confirm-deletion`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json();
}

// ---------------------------------------------------------------
// Document generation — Excel & PowerPoint
// ---------------------------------------------------------------
export async function planDocument(request, docType, receipt = {}) {
  const res = await send(`${BACKEND_URL}/generate/plan`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ request, doc_type: docType, ...receiptFields(receipt) }),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json(); // { plan, provider, receipt }
}

/**
 * Downloads the actual file. Triggers a real browser download rather
 * than returning the blob, since that's the whole point — a file the
 * user can open in PowerPoint or Excel.
 */
export async function downloadGeneratedFile(plan, docType) {
  const res = await send(`${BACKEND_URL}/generate/file`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ plan, doc_type: docType }),
  });
  if (!res.ok) {
    throw await failed(res);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const ext = docType === "pptx" ? "pptx" : "xlsx";
  const safeTitle = (plan.title || "document").replace(/[^a-z0-9]/gi, "_").slice(0, 40);
  a.download = `${safeTitle}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------
// Web search / research
// ---------------------------------------------------------------
export async function runWebSearch(query, receipt = {}, model = null, thinking = null) {
  const res = await send(`${BACKEND_URL}/search`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ query, model, thinking, ...receiptFields(receipt) }),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json(); // { answer, sources, provider, thinking, note, warning, receipt }
}

/** Verify mode: opens the pages a saved web-search answer cites and marks its sentences. Can take over a minute. */
export async function checkAnswer(messageId) {
  const res = await send(`${BACKEND_URL}/messages/${encodeURIComponent(messageId)}/check`, {
    method: "POST",
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  return res.json(); // { check, saved, used, max, receipt }
}

/** "Check links": our server opens the addresses and says which pages exist. Only the addresses are sent. */
export async function checkLinks(links) {
  const res = await send(`${BACKEND_URL}/links/check`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ links }),
  });
  if (!res.ok) {
    throw await failed(res);
  }
  const { results } = await res.json();
  if (!Array.isArray(results)) throw new Error(NO_PROPER_ANSWER);
  return results; // [{ url, mark, why?, title?, to?, front?, file? }]
}

// ---------------------------------------------------------------
// Boxes (instructions + notes) — all require login
// ---------------------------------------------------------------
async function boxRequest(method, path, body, errLabel, signal) {
  const res = await send(`${BACKEND_URL}${path}`, {
    method,
    signal,
    headers: await authHeaders(body ? { "Content-Type": "application/json" } : {}),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await failed(res); // Canvas C1: status 409 = changed somewhere else
    err.message = `${errLabel}: ${err.message}`;
    throw err;
  }
  return res.json();
}

export const listModels = (signal) => boxRequest("GET", "/models", null, "Could not load models", signal);
export const listBoxes = () => boxRequest("GET", "/boxes", null, "Could not load workforces");
export const createBox = (title, instructions = "") =>
  boxRequest("POST", "/boxes", { title, instructions }, "Could not create workforce");
export const getBox = (boxId) => boxRequest("GET", `/boxes/${boxId}`, null, "Could not load workforce");
export const updateBox = (boxId, updates) =>
  boxRequest("PATCH", `/boxes/${boxId}`, updates, "Could not save workforce");
export const deleteBox = (boxId) =>
  boxRequest("DELETE", `/boxes/${boxId}`, null, "Could not delete workforce");
export const addBoxNote = (boxId, content, source = "user") =>
  boxRequest("POST", `/boxes/${boxId}/notes`, { content, source }, "Could not add note");
export const suggestBoxNotes = (boxId, userMessage, assistantReply) =>
  boxRequest(
    "POST",
    `/boxes/${boxId}/suggest-notes`,
    { user_message: userMessage, assistant_reply: assistantReply },
    "Could not get suggestions"
  );
export const updateBoxNote = (boxId, noteId, content) =>
  boxRequest("PATCH", `/boxes/${boxId}/notes/${noteId}`, { content }, "Could not save note");
export const deleteBoxNote = (boxId, noteId) =>
  boxRequest("DELETE", `/boxes/${boxId}/notes/${noteId}`, null, "Could not delete note");
export const listBoxFiles = (boxId) =>
  boxRequest("GET", `/boxes/${boxId}/files`, null, "Could not load files");
// IM-5a: the text of one stored part (1-based), opened from an answer's "Used N parts" list.
export const readBoxPart = (boxId, fileId, part) =>
  boxRequest("GET", `/boxes/${boxId}/files/${fileId}/parts/${part}`, null, "Could not load this part");
// Exodus step 5: the receipts of a chat (one short line each), and one whole receipt.
export const listReceipts = (chatId) =>
  boxRequest("GET", `/conversations/${chatId}/receipts`, null, "Could not load the receipts");
export const readReceipt = (id) => boxRequest("GET", `/receipts/${id}`, null, "Could not load this receipt");
export const sharedInChat = (chatId) => boxRequest("GET", `/conversations/${chatId}/shared`, null, "Could not add this up");
// SEC-2 part 4: "Never send to AI" on or off.
export const setBoxFileAiOff = (boxId, fileId, off) =>
  boxRequest("PATCH", `/boxes/${boxId}/files/${fileId}`, { ai_off: off }, "Could not change this file");
export const deleteBoxFile = (boxId, fileId) =>
  boxRequest("DELETE", `/boxes/${boxId}/files/${fileId}`, null, "Could not remove file");
export const listBoxLines = (boxId) =>
  boxRequest("GET", `/boxes/${boxId}/lines`, null, "Could not load lines");
export const createBoxLine = (boxId, aId, bId, label = "") =>
  boxRequest("POST", `/boxes/${boxId}/lines`, { a_id: aId, b_id: bId, label }, "Could not create line");
export const deleteBoxLine = (boxId, lineId) =>
  boxRequest("DELETE", `/boxes/${boxId}/lines/${lineId}`, null, "Could not delete line");
export const promoteBoxLine = (boxId, lineId) =>
  boxRequest("POST", `/boxes/${boxId}/lines/${lineId}/promote`, null, "Could not make the line yours");
export const rescanBoxLines = (boxId) =>
  boxRequest("POST", `/boxes/${boxId}/rescan`, null, "Could not scan the files");
export const listBoxGroups = (boxId) =>
  boxRequest("GET", `/boxes/${boxId}/groups`, null, "Could not load groups");
export const createBoxGroup = (boxId, patternType, patternValue = "", name = "") =>
  boxRequest(
    "POST",
    `/boxes/${boxId}/groups`,
    { pattern_type: patternType, pattern_value: patternValue, name },
    "Could not create group"
  );
export const deleteBoxGroup = (boxId, groupId) =>
  boxRequest("DELETE", `/boxes/${boxId}/groups/${groupId}`, null, "Could not delete group");
export const renameBoxGroup = (boxId, groupId, name) =>
  boxRequest("PATCH", `/boxes/${boxId}/groups/${groupId}`, { name }, "Could not rename group");
export const promoteBoxGroup = (boxId, groupId) =>
  boxRequest("POST", `/boxes/${boxId}/groups/${groupId}/promote`, null, "Could not make the group yours");
// SEC-2 part 3: does this person have a running plan ({state: active | ended | none, plan, ends_at}), and using a code.
export const getMyAccess = () => boxRequest("GET", "/account/access", null, "Could not load your plan");
export async function redeemCode(code) {
  const res = await send(`${BACKEND_URL}/account/redeem-code`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ code }),
  });
  if (!res.ok) {
    const err = new Error(await readErrorDetail(res));
    err.status = res.status;
    throw err;
  }
  return res.json();
}
// IM-5b: the person's plan (trial or subscriber), its caps, and how much of the account is used.
export const getMyPlan = () => boxRequest("GET", "/account/plan", null, "Could not load your plan");
// scan = false: one of several files; the caller asks for one re-scan after the last one.
// Exodus: aiOff = the file starts with "Never send to AI" on; hide = the person chose to hide the flagged lines.
// When lines were flagged and nothing was stored, err.flagged says which ones (line and kind, never the text).
export async function uploadBoxFile(boxId, file, { scan = true, aiOff = false, hide = false } = {}) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await send(`${BACKEND_URL}/boxes/${boxId}/files?scan=${scan}&ai_off=${aiOff}&hide=${hide}`, {
    method: "POST",
    headers: await authHeaders(),
    body: formData,
  });
  if (!res.ok) {
    const told = await res.clone().json().catch(() => null);
    const err = await failed(res);
    if (Array.isArray(told?.flags)) {
      err.flagged = { flags: told.flags, count: told.flag_count, canHide: told.can_hide === true, reason: told.reason };
    }
    throw err;
  }
  const row = await res.json();
  if (aiOff && row.ai_off !== true) await setBoxFileAiOff(boxId, row.id, true); // an older server: switch it off right after
  return row;
}

// Exodus step 2: a GitHub repository in a workforce, reading only.
export const getBoxRepo = (boxId) => boxRequest("GET", `/boxes/${boxId}/repo`, null, "Could not load the GitHub connection");
export const startGithub = (boxId) => boxRequest("POST", `/boxes/${boxId}/repo/start`, null, "Could not open GitHub");
export const finishGithub = (code, state) => boxRequest("POST", "/exodus/finish", { code, state }, "GitHub is not connected yet");
export const connectRepo = (boxId, ticket) => boxRequest("POST", `/boxes/${boxId}/repo`, { ticket }, "Could not connect the repository");
export const changeRepo = (boxId, change) => boxRequest("PATCH", `/boxes/${boxId}/repo`, change, "Could not change the connection");
export const disconnectRepo = (boxId) => boxRequest("DELETE", `/boxes/${boxId}/repo`, null, "Could not disconnect");
export const listRepoBranches = (boxId) => boxRequest("POST", `/boxes/${boxId}/repo/branches`, null, "Could not load the branches");
export const checkRepo = (boxId) => boxRequest("POST", `/boxes/${boxId}/repo/check`, null, "Could not read the repository");
export const copyRepoFiles = (boxId, commit, paths, hide = false) =>
  boxRequest("POST", `/boxes/${boxId}/repo/copy`, { commit, paths, hide }, "Could not copy the files");
// Step 2c: files that still wait for approval and are named in this question (the AI asks for others itself, see sendMessage)
export const wantedRepoFiles = (boxId, question, signal) =>
  boxRequest("POST", `/boxes/${boxId}/repo/wanted`, { question, named_only: true }, "Could not look for more files", signal);
export const denyRepoFiles = (boxId, paths) => boxRequest("POST", `/boxes/${boxId}/repo/deny`, { paths }, "Could not save your answer");
export const askRepoFilesAgain = (boxId) => boxRequest("POST", `/boxes/${boxId}/repo/deny`, { forget: true }, "Could not save this");

// IM-4: hand-picked groups and AI proposals
export const suggestBoxGroups = (boxId) =>
  boxRequest("POST", `/boxes/${boxId}/groups/suggest`, null, "Could not get group suggestions");
export const createHandPickedGroup = (boxId, fileIds, name = "") =>
  boxRequest("POST", `/boxes/${boxId}/groups/hand-picked`, { file_ids: fileIds, name }, "Could not create group");
export const approveBoxGroup = (boxId, groupId, updates = {}) =>
  boxRequest("POST", `/boxes/${boxId}/groups/${groupId}/approve`, updates, "Could not approve the proposal");
export const editBoxGroupFiles = (boxId, groupId, fileIds) =>
  boxRequest("PATCH", `/boxes/${boxId}/groups/${groupId}/files`, { file_ids: fileIds }, "Could not change the group's files");

// IM-5b: routes between distant files. Finding stores nothing; only a pinned route is saved.
export const listBoxRoutes = (boxId) =>
  boxRequest("GET", `/boxes/${boxId}/routes`, null, "Could not load routes");
export const findBoxRoutes = (boxId, aId, bId) =>
  boxRequest("POST", `/boxes/${boxId}/routes/find`, { a_id: aId, b_id: bId }, "Could not look for a route");
export const pinBoxRoute = (boxId, fileIds, name = "") =>
  boxRequest("POST", `/boxes/${boxId}/routes`, { file_ids: fileIds, name }, "Could not pin this route");
export const renameBoxRoute = (boxId, routeId, name) =>
  boxRequest("PATCH", `/boxes/${boxId}/routes/${routeId}`, { name }, "Could not rename this route");
export const deleteBoxRoute = (boxId, routeId) =>
  boxRequest("DELETE", `/boxes/${boxId}/routes/${routeId}`, null, "Could not delete this route");

// IM-5b: learning from use: how often each file is cited, and proposals from files cited together.
export const getBoxUse = (boxId) =>
  boxRequest("GET", `/boxes/${boxId}/use`, null, "Could not load how the files are used");
export const dismissUseProposal = (boxId, p) =>
  boxRequest("POST", `/boxes/${boxId}/use/dismiss`, { a_id: p.a_id, b_id: p.b_id, kind: p.kind }, "Could not dismiss this proposal");

// Canvas C1: canvases of a chat and their versions. Only stored and read; these calls never reach an AI.
export const listCanvases = (conversationId) =>
  boxRequest("GET", `/conversations/${conversationId}/canvases`, null, "Could not load the canvases of this chat");
export const openCanvas = (conversationId, title, lang, content) =>
  boxRequest("POST", "/canvases", { conversation_id: conversationId, title, lang, content }, "Could not open the canvas");
export const getCanvas = (id) => boxRequest("GET", `/canvases/${id}`, null, "Could not load this canvas");
export const getCanvasVersion = (id, n) => boxRequest("GET", `/canvases/${id}/versions/${n}`, null, "Could not load this version");
export const saveCanvas = (id, rev, content) => boxRequest("POST", `/canvases/${id}/save`, { rev, content }, "Not saved");
// SEC-2: Apply on a change the AI suggested. It becomes a version of its own.
export const applyCanvasSuggestion = (id, rev, content, places) =>
  boxRequest("POST", `/canvases/${id}/save`, { rev, content, ai_places: places }, "The change was not applied");
export const restoreCanvas = (id, rev, version) =>
  boxRequest("POST", `/canvases/${id}/restore`, { rev, version }, "Could not go back to this version");
export const renameCanvas = (id, title) => boxRequest("PATCH", `/canvases/${id}`, { title }, "Could not rename this canvas");
export const deleteCanvas = (id) => boxRequest("DELETE", `/canvases/${id}`, null, "Could not delete this canvas");
// Canvas C4: workforce files in the canvas. Opening gives { id, conversation_id, existing }. Saving gives { status, file }:
// "conflict" (the file was replaced somewhere else) and "name_taken" change nothing.
export const openBoxFileInCanvas = (boxId, fileId) =>
  boxRequest("POST", `/boxes/${boxId}/files/${fileId}/canvas`, null, "Could not open this file");
export const saveCanvasToFile = (id, body) => boxRequest("POST", `/canvases/${id}/to-file`, body, "Not saved to the workforce");
export const loadCanvasFromFile = (id, rev) => boxRequest("POST", `/canvases/${id}/from-file`, { rev }, "Could not load the file");
// Canvas C3: how many canvas requests were used today.
export const getCanvasUse = () => boxRequest("GET", "/canvas-ai", null, "Could not load your canvas requests");
/**
 * Canvas C3: asks the AI to make or change a canvas. The answer comes as lines of JSON; onStep gets the ones on the
 * way, and the last one ("done") is returned. Aborting `signal` stops the work on the server too.
 * An error has .fromServer when the server itself said what went wrong; without it the connection was lost.
 */
export const askCanvas = (body, signal, onStep) => askSteps("/canvas-ai", body, signal, onStep);

// Exodus step 3: changes to the connected repository. The AI writes them, the person approves them, and they go to GitHub
// as a pull request. suggestChange is read like askCanvas.
export const suggestChange = (boxId, body, signal, onStep) => askSteps(`/boxes/${boxId}/repo/suggest`, body, signal, onStep);
export const lookAtChange = (boxId, body) => boxRequest("POST", `/boxes/${boxId}/repo/look`, body, "Not ready to send");
export const sendChange = (boxId, body) => boxRequest("POST", `/boxes/${boxId}/repo/send`, body, "Not sent");
// Step 3b: does this message ask for a change to a file? { paths, full_name, off }, off = why changes don't work now. No AI reads it.
export const asksForChange = (boxId, message, signal) =>
  boxRequest("POST", `/boxes/${boxId}/repo/asks-change`, { message }, "Could not check for a change", signal);
export const mayChangeRepo = (boxId) => boxRequest("GET", `/boxes/${boxId}/repo/may-change`, null, "Could not load the GitHub connection");

async function askSteps(path, body, signal, onStep) {
  const told = (message, status) => Object.assign(new Error(message), { fromServer: true, status });
  const res = await send(`${BACKEND_URL}${path}`, {
    method: "POST",
    signal,
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw told(await readErrorDetail(res), res.status);
  const end = await readSteps(res, onStep);
  if (end.type === "error") throw Object.assign(told(end.message), { used: end.used, ...(end.receipt ? { receipt: end.receipt } : {}) });
  return end;
}

// Reads JSON lines as they arrive. Returns the last one ("done" or "error"); onStep gets every one before it.
async function readSteps(res, onStep) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read().catch((err) => {
      if (err?.name === "AbortError") throw err; // the Stop button
      return { done: true };
    });
    rest += decoder.decode(value, { stream: !done });
    const lines = rest.split("\n");
    rest = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const step = JSON.parse(line);
      if (step.type === "done" || step.type === "error") return step;
      onStep(step);
    }
    if (done) throw new Error("The connection was lost.");
  }
}

// SU-3: images. Tiers, prices, sizes and limits come from the server (imageStatus).
export const getImageStatus = () => boxRequest("GET", "/images/status", null, "Could not load image settings");
export const buildImagePrompt = (positive, negative, ratio, tier, receipt) =>
  boxRequest("POST", "/images/prompt", { positive, negative, ratio, tier, ...receiptFields(receipt) }, "Could not build the prompt");
export const startImage = (positive, negative, prompt, ratio, tier, receipt) =>
  boxRequest("POST", "/images", { positive, negative, prompt, ratio, tier, ...receiptFields(receipt) }, "Could not start the image");
export const getImageProgress = (jobId) =>
  boxRequest("GET", `/images/${jobId}`, null, "Could not check the image");
export async function fetchImageBlob(jobId) {
  const res = await send(`${BACKEND_URL}/images/${jobId}/file`, { headers: await authHeaders() });
  if (!res.ok) throw new Error(await readErrorDetail(res));
  return res.blob();
}