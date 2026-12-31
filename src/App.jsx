import { useState, useRef, useEffect, useMemo } from "react";
import {
  sendMessage,
  asksForChange,
  wantedRepoFiles,
  suggestChange,
  uploadDocument,
  runAgentTask,
  createConversation,
  getConversationMessages,
  saveMessage,
  planDocument,
  downloadGeneratedFile,
  runWebSearch,
  updateConversation,
  listModels,
  uploadPicture,
  dropPicture,
  listCanvases,
  openCanvas,
  askCanvas,
  getCanvasUse,
  openBoxFileInCanvas,
  listReceipts,
} from "./api";
import { changeAnswer } from "./repoChange";
import { baseName } from "./repoPick";
import { preparePicture, MAX_PICTURES } from "./pictureEncode";
import { sortPicks, kindLabel, isPlainText } from "./uploadRoute"; // UP-3: the one Upload button
import { hideSecrets } from "./hideLines"; // Exodus: hide the lines of a document that hold a key
import { takeStills } from "./videoStills"; // UP-3: a video is read as stills taken in this browser
import { useStreamingText } from "./useStreamingText";
import SettingsPanel from "./SettingsPanel";
import HistorySidebar from "./HistorySidebar";
import { useAuth } from "./AuthContext";
import AuthScreen from "./AuthScreen";
import { buildCompressedSaveFile, downloadSaveFile, parseCompressedSaveFile, unpackMessage } from "./eincm";
import { keepThoughts, nextLive, levelsOf, readShow, saveShow } from "./thinking";
import { messageFromRow } from "./messageMapping";
import { foldRows, replaceMessage, shownMessages } from "./messageVersions";
import Backdrop from "./components/Backdrop";
import KashirMenu, { KashirTabs } from "./components/KashirMenu";
import { useAppearance } from "./AppearanceContext";
import { useLook } from "./useLook";
import { useNeoChats } from "./neoChats";
import { RecordColumn } from "./recordContext";
import { joinReceipts, ReceiptLines, ShowShared } from "./receipts";
import { NeoCommand, NeoHead, NeoNav, NeoTabs } from "./components/NeoFrame";
import { AcentHead, AcentMap } from "./components/AcentFrame";
import { useNeoKeys } from "./useNeoKeys";
import HistoryRail from "./components/HistoryRail";
import MobileTopBar from "./components/MobileTopBar";
import TopBar from "./components/TopBar";
import MessageList from "./components/MessageList";
import ChatInput from "./components/ChatInput";
import PreviewModal from "./components/PreviewModal";
import SharedInChat from "./components/SharedInChat";
import EincmDialog from "./components/EincmDialog";
import BoxPanel from "./components/BoxPanel";
import { takeGithubReturn } from "./githubReturn";
import VaultDialog from "./components/VaultDialog";
import ConfirmHost from "./components/ConfirmDialog";
import { useVault } from "./useVault";
import { useIsMobile } from "./useIsMobile";
import { spotlightFrom } from "./answerTrace";
import CanvasPanel from "./components/CanvasPanel";
import CanvasStrip from "./components/CanvasStrip";
import PlanGate from "./components/PlanGate";
import { findSecret } from "./secretCheck";
import { confirmDialog } from "./confirm";
import { CanvasCards, OpenInCanvas } from "./canvasContext";
import { appliesAtOnce, canvasKindFor, MAX_REQUEST, placesText, replyFor } from "./canvasAsk";
import { guessLang, titleFor } from "./canvasKinds";
import { flushAll, forgetSavers, hasUnsaved } from "./canvasSaver";

let idCounter = 0;
const nextId = () => `m-${Date.now()}-${idCounter++}`;

// Greeting / status messages are marked isGreeting so they are never sent
// to the AI as part of the conversation and never saved in .mchat files.
function systemMessage(content, extra = {}) {
  return { id: nextId(), role: "assistant", type: "text", content, isGreeting: true, ...extra };
}

// "groq" or, when it thought harder than Low, "groq · mid".
function providerTag(data) {
  const level = data.thinking && data.thinking !== "low" ? ` · ${data.thinking}` : "";
  return `${data.provider || ""}${level}`;
}

function firstNameOf(user) {
  const full = user?.user_metadata?.full_name || user?.user_metadata?.name;
  return full ? String(full).trim().split(/\s+/)[0] : "";
}

function greetingFor(user, text) {
  const name = firstNameOf(user);
  return systemMessage(`Hi${name ? ` ${name}` : ""} — ${text}`);
}

const without = (map, key) => Object.fromEntries(Object.entries(map).filter(([k]) => k !== key));

export default function App() {
  const { user, loading: authLoading } = useAuth();
  // Encrypted Incognito Vault (on-device only). Locks itself when the account changes.
  const vault = useVault(user?.id);
  const isMobile = useIsMobile();
  const look = useLook();
  const kashir = look === "kashirax";
  const neo = look === "neoxa";
  const acent = look === "acentxe";
  const roomy = useIsMobile("(min-width: 1100px)"); // AcentXE: room for the map of the chat
  const wide = useIsMobile("(min-width: 1240px)"); // NeoXA: room for the column on the right
  const { settings: appearance } = useAppearance();

  // messages: { id, role: "user"|"assistant", type: "text"|"doc-card"|"search-card"|"doc-gen-card", content, ... }
  const [messages, setMessages] = useState(() => [
    systemMessage("I'm ready when you are. Ask me anything, or upload a file (a document, code, a picture or a video) and I'll read it for you."),
  ]);

  // Earlier versions (messageVersions.js): which one the person looks at, what is being replaced right now, and the
  // message being edited. `messages` holds only the newest versions; `shown` is what is drawn.
  const [versionPicks, setVersionPicks] = useState({});
  const [replacing, setReplacing] = useState(null); // { id, text? }
  const [editing, setEditing] = useState(null); // { id, text }
  const shown = useMemo(() => shownMessages(messages, versionPicks, replacing), [messages, versionPicks, replacing]);
  const savedIdsRef = useRef(new Map()); // message id on this screen -> promise of its id in the database

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeDoc, setActiveDoc] = useState(null); // { text, fileName }
  const [lastDocAnswer, setLastDocAnswer] = useState(null); // most recent AI answer on activeDoc
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [wakingBackend, setWakingBackend] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState("usage");

  // Conversation persistence
  const [conversationId, setConversationId] = useState(null);
  const [isIncognito, setIsIncognito] = useState(false);
  const [incognitoSessions, setIncognitoSessions] = useState([]); // [{ id, title, vaulted }] — vaulted ones are also kept encrypted on this device
  const [eincmDialogOpen, setEincmDialogOpen] = useState(false);
  const [eincmImportError, setEincmImportError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [expandedPreview, setExpandedPreview] = useState(null); // { plan, docType } | null
  const [searchMode, setSearchMode] = useState(false);
  const [imageOpen, setImageOpen] = useState(false); // the Image Meter panel (SU-3)
  const [imageBusyId, setImageBusyId] = useState(null); // chat message of the picture being made (one at a time)
  const [searching, setSearching] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false); // NeoXA: Ctrl K
  const [recordHost, setRecordHost] = useState(null); // NeoXA: where an answer draws its record
  const [accessHost, setAccessHost] = useState(null); // NeoXA: where a workforce draws its access record
  const [recordPick, setRecordPick] = useState(null); // { id, last }: an older answer whose record was asked for
  const [boxPanelOpen, setBoxPanelOpen] = useState(false);
  const [pendingText, setPendingText] = useState(null); // first message typed on the Workforce page
  const [boxPanelTarget, setBoxPanelTarget] = useState(null); // workforce to open straight away (from the pill)
  const [githubBack, setGithubBack] = useState(null); // Exodus: { boxId, code, state, chosen, error } right after GitHub sent the person back
  const [boxSpotlight, setBoxSpotlight] = useState(null); // IM-5a: what "Show in graph" lights up
  const [activeBoxId, setActiveBoxId] = useState(null); // box attached to the current chat
  // Model picker (SU-2). "auto" = the normal free chain. frontierInfo = { trial_total, trial_left }.
  const [models, setModels] = useState([]);
  // "" = the server answers. "waking" / "down" = it has not answered yet; the app keeps trying by itself.
  const [server, setServer] = useState("");
  const [serverTry, setServerTry] = useState(0); // "Try now"
  const [frontierInfo, setFrontierInfo] = useState(null);
  const [selectedModel, setSelectedModel] = useState("auto");
  // Thinking level (UP-2a): low | mid | high | max. Kept for this session only, so a costly level is never left on by accident.
  const [selectedThinking, setSelectedThinking] = useState("low");
  // "Show the thinking": the switch, and what the models wrote before the answers on the screen: { message id: thoughts }.
  const [showThinking, setShowThinking] = useState(readShow);
  const [thoughts, setThoughts] = useState({});
  // What the AI is doing right now, for the chat whose first message is `first`. See nextLive (thinking.js) and LiveReply.jsx.
  const [live, setLive] = useState(null);
  const [receiptLines, setReceiptLines] = useState(() => new Map());
  const [sharedOpen, setSharedOpen] = useState(null); // the chat whose "Everything shared in this chat" is open
  useEffect(() => setThoughts((prev) => keepThoughts(prev, messages)), [messages]);
  // UP-2b pictures attached to the NEXT message: [{ key, id, url, width, height, bytes, name }]. `url` is a local
  // preview (blob:) that never leaves this browser; `id` is the server's 10-minute memory hold. Never in incognito.
  const [pictures, setPictures] = useState([]);
  // UP-3 one Upload button. A VIDEO attached to the next message is read as stills taken in this browser:
  // { key, name, seconds, at: [seconds], stills: [{ key, id, blob, url, width, height }] }. The video never leaves.
  // A picture or still with no `id` yet waits HERE, not uploaded, while the chosen model can't read pictures;
  // it is uploaded the moment a model that can is picked. Up to 2 pictures OR 1 video, plus 1 document.
  const [video, setVideo] = useState(null);
  const [preparing, setPreparing] = useState(false); // redrawing a picture or taking a video's stills
  const [upCount, setUpCount] = useState(0); // pictures / stills on their way to the server
  const pictureBusy = preparing || upCount > 0;
  // Incognito chats never use a box, whatever is selected.
  const effectiveBoxId = isIncognito ? null : activeBoxId;
  // Canvas C1. Both remember WHICH chat they belong to, so leaving a chat (in any way) hides its canvas by itself.
  const [canvasOpen, setCanvasOpen] = useState(null); // { chat, id }
  const [canvasList, setCanvasList] = useState({ chat: null, items: [] });
  const canvasChat = isIncognito ? null : conversationId; // incognito chats have no canvas
  const canvases = canvasChat && canvasList.chat === canvasChat ? canvasList.items : [];
  const canvasId = canvasChat && canvasOpen?.chat === canvasChat && !boxPanelOpen ? canvasOpen.id : null;
  // Canvas C3: the AI builds and changes a canvas. One request at a time.
  const [canvasJob, setCanvasJob] = useState(null); // { chat, id (null = a new canvas), since, again }
  const [canvasUse, setCanvasUse] = useState(null); // { used, max } canvas requests today
  const [suggestions, setSuggestions] = useState({}); // SEC-2: AI changes that wait for Apply, by canvas id. Only on this page
  const waitingRef = useRef(false);
  waitingRef.current = Object.keys(suggestions).length > 0;
  const [canvasChanges, setCanvasChanges] = useState(null); // { id, version }: "See changes" was pressed
  const [canvasNote, setCanvasNote] = useState(null); // { id, text, changes }: the last result, shown in the canvas on phones
  const [newCanvas, setNewCanvas] = useState(false); // "New canvas" was chosen
  const [canvasOff, setCanvasOff] = useState(null); // ✕ on the label: what it was removed from
  const canvasPanelRef = useRef(null);
  const canvasChatRef = useRef(null);
  canvasChatRef.current = canvasChat;
  const importFileRef = useRef(null);
  const { displayed, stream, finish } = useStreamingText();
  // UP-1a Stop button: the open /chat request (if any) and whether Stop can act on it.
  const abortRef = useRef(null);
  // Exodus 2c: a question that needs files the AI may not see yet waits here for the person: Approve, Deny or the list.
  const [fileAsk, setFileAsk] = useState(null); // { files, near, commit, full_name, boxId, chat, finish }
  const [changeOk, setChangeOk] = useState(null); // Exodus step 3b: "Change README.md?", see ChangeAsk.jsx
  const agreedRef = useRef(null); // { key, paths }: they said yes, and the AI asked something back
  const [changeAsk, setChangeAsk] = useState(null); // Exodus step 3: a change that waits for approval, see RepoChange.jsx
  const [changeJob, setChangeJob] = useState(null); // words while the AI writes a change
  const hereRef = useRef({});
  const approvedForRef = useRef(new Map()); // question -> files approved for it, so Regenerate sends them first again
  const askMapNextRef = useRef(false); // IM-5a: the next message came from "Ask about this map"
  const [stoppable, setStoppable] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState(null);

  // Every incognito session's messages, kept ONLY in this browser tab's memory
  // (never sent to the database). Lets you switch between incognito sessions
  // without losing or mixing up their messages.
  const incognitoStoreRef = useRef({});
  // Guards against a slow chat-load finishing after you've already clicked another chat.
  const loadSeqRef = useRef(0);

  // Keep the active incognito session's messages mirrored into the in-memory store.
  // If the vault is unlocked and this session belongs to it, also queue an
  // encrypted, debounced save to THIS DEVICE's vault (never the server).
  useEffect(() => {
    if (isIncognito && conversationId) {
      incognitoStoreRef.current[conversationId] = messages;

      if (vault.isUnlocked) {
        const session = incognitoSessions.find((s) => s.id === conversationId);
        if (session?.vaulted) {
          vault.saveSession({ id: session.id, title: session.title, messages });
        }
      }
    }
  }, [messages, isIncognito, conversationId, incognitoSessions, vault.isUnlocked]);

  // After a successful unlock, bring the vault's chats back into the sidebar.
  useEffect(() => {
    const restored = vault.restoredSessions;
    if (!restored.length) return;
    restored.forEach((s) => {
      incognitoStoreRef.current[s.id] = s.messages;
    });
    setIncognitoSessions((prev) => {
      const have = new Set(prev.map((p) => p.id));
      const extra = restored
        .filter((s) => !have.has(s.id))
        .map((s) => ({ id: s.id, title: s.title, vaulted: true }));
      return extra.length ? [...prev, ...extra] : prev;
    });
  }, [vault.restoredSessions]);

  // Exodus 2c: the card belongs to one chat and one workforce. Leaving either one ends the question unanswered.
  hereRef.current = { chat: conversationId, boxId: effectiveBoxId };
  useEffect(() => {
    for (const ask of [fileAsk, changeOk, changeAsk]) {
      if (ask && (ask.chat !== conversationId || ask.boxId !== effectiveBoxId)) ask.finish(null);
    }
  }, [fileAsk, changeOk, changeAsk, conversationId, effectiveBoxId]);

  // PRIVACY: when the logged-in person changes (logout, or someone else logs in),
  // wipe everything the previous person had on screen — messages, incognito chats,
  // attached documents, open dialogs — so nothing leaks between accounts.
  useEffect(() => {
    loadSeqRef.current += 1;
    abortRef.current?.abort(); // a request of the previous person must not land on the new person's screen
    setCanvasUse(null);
    setNewCanvas(false);
    forgetSavers(); // Canvas C1: unsaved canvas text of the previous person
    setCanvasOpen(null);
    setCanvasList({ chat: null, items: [] });
    incognitoStoreRef.current = {};
    approvedForRef.current = new Map();
    setMessages([greetingFor(user, "ready when you are. Ask me anything, or upload a file.")]);
    setActiveBoxId(null);
    setConversationId(null);
    setIsIncognito(false);
    setIncognitoSessions([]);
    setActiveDoc(null);
    setLastDocAnswer(null);
    setInput("");
    setErrorMsg("");
    setEincmImportError("");
    setSearchMode(false);
    setExpandedPreview(null);
    setEincmDialogOpen(false);
    setSettingsOpen(false);
    setHistoryOpen(false);
        setStreamingMsgId(null);
    setActiveBoxId(null);
    setBoxPanelOpen(false);
    setSuggestions({});
  }, [user?.id]);

  // Exodus step 2: back from GitHub. This stands after the effect above, which closes the Workforce page on login.
  useEffect(() => {
    if (!user?.id) return;
    const back = takeGithubReturn();
    if (!back) return;
    if (!back.boxId) {
      setErrorMsg("You are back from GitHub. Open your workforce and press Connect GitHub there once more.");
      return;
    }
    setGithubBack(back);
    openWorkforce(back.boxId);
  }, [user?.id]);

  function pushMessage(msg) {
    const withId = { id: nextId(), ...msg };
    setMessages((prev) => [...prev, withId]);
    return withId.id;
  }

  // The id of a message in the database, or null when it was never saved.
  async function savedIdOf(m) {
    if (savedIdsRef.current.has(m.id)) return (await savedIdsRef.current.get(m.id)) || null;
    return String(m.id).startsWith("m-") ? null : m.id; // a message of a reopened chat has the id of its row
  }

  // Shows an answer and saves it. `swap` = what it replaces: { ids, replaces, user?, userMeta? }; `user` is the edited
  // message, which is shown and saved together with its answer, so nothing changes when the AI fails.
  function deliverAnswer(convId, answer, meta, swap = null, thought = null) {
    const msg = { id: nextId(), role: "assistant", type: "text", ...answer };
    if (thought) setThoughts((prev) => ({ ...prev, [msg.id]: thought }));
    if (swap) {
      setMessages((prev) => replaceMessage(prev, swap.ids, swap.user ? [swap.user, msg] : [msg]));
      setReplacing(null);
    } else {
      setMessages((prev) => [...prev, msg]);
    }
    streamIntoMessage(msg.id, msg.content);
    const link = swap?.replaces ? { replaces: swap.replaces } : {};
    const save = (extra) => persistMessage(convId, "assistant", msg.content, { type: "text", ...meta, ...extra });
    if (!swap?.user) {
      savedIdsRef.current.set(msg.id, save(link));
      return;
    }
    const userSaved = persistMessage(convId, "user", swap.user.content, { type: "text", ...swap.userMeta, ...link });
    savedIdsRef.current.set(swap.user.id, userSaved);
    // One after the other, so the order is right. Without the message its answer would hang under the old one.
    savedIdsRef.current.set(msg.id, Promise.resolve(userSaved).then((id) => (id ? save({}) : null)));
  }

  // Canvas C1: the canvases of the chat on screen (names only).
  useEffect(() => {
    if (!canvasChat || !user?.id) return;
    let left = false;
    listCanvases(canvasChat)
      .then((d) => {
        if (left) return;
        // One opened while the list was on its way is kept.
        setCanvasList((prev) => {
          const have = new Set(d.canvases.map((c) => c.id));
          const extra = prev.chat === canvasChat ? prev.items.filter((c) => !have.has(c.id)) : [];
          return { chat: canvasChat, loaded: true, items: [...d.canvases, ...extra] };
        });
      })
      .catch((err) => console.warn("Canvas list failed (non-fatal):", err.message));
    return () => { left = true; };
  }, [canvasChat, user?.id]);

  // Canvas C1: save at once when the tab goes to the background, and warn before closing it with unsaved text.
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flushAll();
    const onLeave = (e) => {
      if (!hasUnsaved() && !waitingRef.current) return;
      flushAll();
      e.preventDefault();
      e.returnValue = "";
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("online", flushAll);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onLeave);
      window.removeEventListener("online", flushAll);
    };
  }, []);

  // "Open in Canvas" on a code block. The server gives the canvas that is already there if the block was opened before.
  async function openCodeInCanvas(rawLang, code) {
    setErrorMsg("");
    const lang = guessLang(rawLang, code);
    const title = titleFor(lang, code);
    try {
      const chat = canvasChat || (await ensureConversation(title));
      const done = await withWakeDetection(openCanvas(chat, title, lang, code));
      setCanvasList((prev) => {
        const items = prev.chat === chat ? prev.items : [];
        return { chat, loaded: prev.chat === chat && prev.loaded, items: items.some((c) => c.id === done.id) ? items : [...items, { id: done.id, title, lang }] };
      });
      showCanvas(chat, done.id);
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  function showCanvas(chat, id) {
    setCanvasOpen({ chat, id });
    setCanvasOff(null); // opening a canvas points the message box at it again
    setNewCanvas(false);
    setCanvasChanges(null);
  }

  // Canvas C3: where the next message goes. The label in the message box always shows it; without the label it is a
  // normal chat message. An open canvas comes first, then "New canvas": chosen, or offered by a rule on this device
  // (canvasAsk.js) while you type.
  const canvasTitle = canvases.find((c) => c.id === canvasId)?.title;
  const suggestCanvas = !canvasOff && !effectiveBoxId && !activeDoc && !pictures.length && !video && input.length <= MAX_REQUEST && canvasKindFor(input);
  let canvasTarget = null;
  if (!isIncognito && !searchMode && !boxPanelOpen) {
    if (newCanvas) canvasTarget = { kind: "new", lang: canvasKindFor(input, true) };
    else if (canvasId && canvasOff !== canvasId) canvasTarget = { kind: "change", title: canvasTitle || "Untitled" };
    else if (suggestCanvas) canvasTarget = { kind: "new", lang: suggestCanvas };
  }
  const canvasAimed = !!canvasTarget;

  function dropCanvasTarget() {
    setNewCanvas(false);
    setCanvasOff(canvasId || "suggestion");
  }

  function toggleNewCanvas() {
    if (canvasTarget?.kind === "new") return dropCanvasTarget();
    setSearchMode(false);
    setNewCanvas(true);
    focusInput();
  }

  // An emptied message box forgets that the offer was refused.
  useEffect(() => {
    if (!input) setCanvasOff((off) => (off === "suggestion" ? null : off));
  }, [input]);

  // "New canvas" belongs to the chat it was chosen in.
  useEffect(() => setNewCanvas(false), [conversationId, isIncognito]);

  useEffect(() => {
    if (!canvasAimed || canvasUse) return;
    let left = false;
    getCanvasUse()
      .then((d) => !left && setCanvasUse({ used: d.used, max: d.max }))
      .catch((err) => console.warn("Canvas requests could not be counted (non-fatal):", err.message));
    return () => { left = true; };
  }, [canvasAimed, canvasUse]);

  // After a Stop or a lost connection: is there a canvas in this chat that we don't know yet?
  async function madeAnyway(chat) {
    try {
      const d = await listCanvases(chat);
      const isNew = d.canvases.some((c) => !canvases.some((have) => have.id === c.id));
      setCanvasList((prev) => (prev.chat === chat || canvasChatRef.current === chat ? { chat, loaded: true, items: d.canvases } : prev));
      return isNew;
    } catch {
      return false;
    }
  }

  // SEC-2 part 4: asks before a key or password goes to the AI. `text` = what the person wrote (or a document),
  // `panel` = the open canvas, whose text goes too. Answers true when it may be sent. "Send anyway" holds for this one
  // request only: the next one asks again.
  async function maySend(text, panel, where = "your message") {
    const allowed = new Set();
    for (;;) {
      const inText = findSecret(text, allowed);
      const found = inText || (panel ? findSecret(panel.text(), allowed) : null);
      if (!found) return true;
      const answer = await confirmDialog({
        title: `This looks like it contains ${found.label}`,
        message: `${inText ? `In ${where}` : `Line ${found.line} of the canvas`}: ${found.shown}\n\nIf you send it, it goes to an AI provider. It is better to take it out first.`,
        cancelLabel: "Don't send",
        cancelIsBest: true,
        extraLabel: inText ? null : "Go to the line",
        confirmLabel: "Send anyway",
      });
      if (answer === "extra") panel.goToLine(found.line);
      if (answer !== true) return false;
      allowed.add(found.value); // there may be another one
    }
  }

  // Sends one request to the canvas AI: `id` = the canvas to change, or null for a new one. Only the request, that
  // canvas (or the kind of a new one, `lang`), the selected `lines` and an `error` the person chose to include are sent; never the chat.
  // Answers true when it worked. If the server never started, the message is taken away again, so nothing is lost.
  async function askCanvasAi(text, { id = null, lang = "html", lines = null, error = null } = {}) {
    if (loading || searching || generating) return false;
    if (text.length > MAX_REQUEST) {
      setErrorMsg(`A canvas request can be up to ${MAX_REQUEST.toLocaleString()} characters long. Yours has ${text.length.toLocaleString()}. Press ✕ on the canvas label to send it as a normal message.`);
      return false;
    }
    const offFile = id && canvasPanelRef.current?.aiOff?.();
    if (offFile) {
      setErrorMsg(`${offFile} is set to "Never send to AI", so the AI can't work on this canvas. You can change that in the workforce's file list.`);
      return false;
    }
    if (!(await maySend(text, id ? canvasPanelRef.current : null))) return false;
    setErrorMsg("");
    setCanvasNote(null);
    setCanvasChanges(null);
    setLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    setStoppable(true);
    const panel = () => (id && canvasPanelRef.current?.id === id ? canvasPanelRef.current : null);
    const onScreen = () => canvasChatRef.current === chat;
    const tell = (words, extra) => id && setCanvasNote({ id, text: words, ...extra });
    let chat = canvasChat;
    let started = false; // the server's first line came
    let asked = false; // the request left this device, so the AI may have it before that line comes
    let sentId = null;
    const receiptId = crypto.randomUUID(); // Exodus step 5
    try {
      setCanvasJob({ chat, id, since: Date.now(), again: false });
      const rev = id ? await panel().prepareForAi() : undefined;
      sentId = pushMessage({ role: "user", type: "text", content: text, forCanvas: true });
      if (!chat) {
        chat = await ensureConversation(text);
        canvasChatRef.current = chat; // the screen follows a moment later
        setCanvasJob((j) => j && { ...j, chat });
      }
      let begun;
      const first = new Promise((resolve) => { begun = resolve; });
      asked = true;
      const asking = askCanvas(
        { conversation_id: chat, request: text, receipt_id: receiptId, ...(id ? { canvas_id: id, rev, propose: !appliesAtOnce() } : { lang }), ...(lines || {}), ...(error ? { error } : {}) },
        controller.signal,
        (step) => {
          if (step.type === "start") {
            started = true;
            setCanvasUse({ used: step.used, max: step.max });
            persistMessage(chat, "user", text);
            begun();
          }
          if (step.type === "again") setCanvasJob((j) => j && { ...j, again: true, chars: 0 });
          if (step.type === "wait" && step.chars) setCanvasJob((j) => j && { ...j, chars: step.chars });
        }
      );
      asking.catch(() => {}); // it is awaited below
      await withWakeDetection(Promise.race([first, asking]));
      const done = await asking;
      if (Number.isInteger(done.used)) setCanvasUse({ used: done.used, max: done.max });
      const [shown, saved] = receiptOf(done);

      if (done.proposed) {
        const wait = "This is only a suggestion. It is used when you press Apply in the canvas.";
        const words = [String(done.note || "").trim(), wait].filter(Boolean).join("\n\n");
        setSuggestions((prev) => ({ ...prev, [id]: { ...done.proposed, chat, places: done.places || 1, note: done.note || "", request: text, lines } }));
        persistMessage(chat, "assistant", words, { type: "text", provider: "qwen4", ...saved });
        if (onScreen()) streamIntoMessage(pushMessage({ role: "assistant", type: "text", content: words, provider: "qwen4", forCanvas: true, ...shown }), words);
        return true;
      }

      const reply = replyFor(done);
      const touched = done.canvas || (id ? { id, version: canvasPanelRef.current?.version?.() || 1 } : null);
      const card = touched && {
        id: touched.id,
        version: touched.version,
        places: done.places || 0,
        ...(done.kind === "new" ? { made: true } : {}),
      };
      persistMessage(chat, "assistant", reply, { type: "text", provider: "qwen4", ...saved, ...(card ? { canvas: card } : {}) });
      if (done.kind === "new") {
        setCanvasList((prev) => {
          const items = prev.chat === chat ? prev.items.filter((c) => c.id !== done.canvas.id) : [];
          return { chat, loaded: prev.chat === chat && prev.loaded, items: [...items, { id: done.canvas.id, title: done.title, lang }] };
        });
      }
      if (done.kind === "change") await panel()?.reload().catch(() => {});
      if (onScreen()) {
        const msgId = pushMessage({ role: "assistant", type: "text", content: reply, provider: "qwen4", forCanvas: true, ...shown, ...(card ? { canvas: card } : {}) });
        streamIntoMessage(msgId, reply);
        if (done.kind === "new") showCanvas(chat, done.canvas.id);
      }
      tell(reply, done.kind === "change" ? { changes: done.canvas.version } : {});
      return true;
    } catch (err) {
      const stopped = err?.name === "AbortError";
      if (Number.isInteger(err.used)) setCanvasUse((u) => u && { ...u, used: err.used });
      else setCanvasUse(null); // read again
      // The version may have been written in the last moment, so look before saying that nothing changed.
      let finished = false;
      if (id && (started || err.status === 409)) finished = (await panel()?.reload().catch(() => false)) || false;
      if (!id && started) finished = await madeAnyway(chat);
      const lost = !stopped && !err.fromServer && started;
      const words = finished && err.status !== 409
        ? id ? "The AI had already finished, so its version was saved. You can undo it in the canvas." : "The AI had already finished. The new canvas is in the row above the chat."
        : stopped
        ? id ? "Stopped. Your canvas was not changed." : "Stopped. No canvas was made."
        : finished
        ? "This canvas was changed somewhere else. The newest version is on the screen now. Look at it and ask again."
        : lost
        ? "The connection was lost before the AI was done. Try again."
        : err.message;
      if (!started && sentId) setMessages((prev) => prev.filter((m) => m.id !== sentId));
      tell(words);
      if (stopped || finished) {
        if (onScreen()) pushMessage(systemMessage(words, { isStatus: true, ...(asked ? { receipt: { id: receiptId } } : {}) }));
      } else {
        setErrorMsg(words);
        if (onScreen()) noteWhoGotIt(err, asked ? { id: receiptId, chat } : null);
      }
      if (!id && !started) setInput((now) => now || text);
      return false;
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setStoppable(false);
      setCanvasJob(null);
      setLoading(false);
    }
  }

  // The person pressed Apply (`applied` = the new version) or let the suggestion go (null).
  function handleSuggestionDone(id, applied) {
    const s = suggestions[id];
    setSuggestions((prev) => without(prev, id));
    if (!s || !applied) return;
    const words = `Applied. ${placesText(s.places)}.`;
    const card = { id, version: applied.version, places: s.places };
    persistMessage(s.chat, "assistant", words, { type: "text", canvas: card });
    if (canvasChatRef.current === s.chat) pushMessage({ role: "assistant", type: "text", content: words, forCanvas: true, canvas: card });
  }

  function handleCanvasChanged(id, change) {
    setCanvasList((prev) => ({ ...prev, items: prev.items.map((c) => (c.id === id ? { ...c, ...change } : c)) }));
  }

  function handleCanvasDeleted(id) {
    setCanvasList((prev) => ({ ...prev, items: prev.items.filter((c) => c.id !== id) }));
    setSuggestions((prev) => without(prev, id));
    setCanvasOpen(null);
  }

  // UP-2b: can the chosen model read pictures? (The server says so in model.caps.)
  const currentModel = models.find((m) => m.id === selectedModel) || models[0] || null;
  const modelSees = !!currentModel && Array.isArray(currentModel.caps) && currentModel.caps.includes("vision");
  const visionModel = models.find((m) => m.id === "qwen4" && Array.isArray(m.caps) && m.caps.includes("vision")) || null;

  // UP-3: what is still waiting (no id) is uploaded once the chosen model reads pictures. Keys of what is
  // attached right now, so a picture removed while it was on its way is dropped on the server too.
  const liveKeysRef = useRef(new Set());
  liveKeysRef.current = new Set([...pictures.map((p) => p.key), ...(video ? video.stills.map((x) => x.key) : [])]);
  const inFlightRef = useRef(new Set());
  useEffect(() => {
    if (!modelSees || isIncognito) return;
    const waiting = [
      ...pictures.filter((p) => !p.id).map((p) => ({ key: p.key, blob: p.blob, still: false })),
      ...(video ? video.stills.filter((x) => !x.id).map((x) => ({ key: x.key, blob: x.blob, still: true })) : []),
    ].filter((w) => !inFlightRef.current.has(w.key));
    if (!waiting.length) return;
    waiting.forEach((w) => inFlightRef.current.add(w.key));
    setUpCount((n) => n + 1);
    (async () => {
      try {
        for (const w of waiting) {
          if (!liveKeysRef.current.has(w.key)) continue; // removed before it was sent
          const up = await withWakeDetection(uploadPicture(w.blob));
          if (!liveKeysRef.current.has(w.key)) {
            dropPicture(up.image_id); // removed while it was on its way
            continue;
          }
          if (w.still) {
            setVideo((v) => (v ? { ...v, stills: v.stills.map((x) => (x.key === w.key ? { ...x, id: up.image_id } : x)) } : v));
          } else {
            setPictures((prev) => prev.map((p) => (p.key === w.key ? { ...p, id: up.image_id, bytes: up.bytes } : p)));
          }
        }
      } catch (err) {
        setErrorMsg(err.message);
      } finally {
        waiting.forEach((w) => inFlightRef.current.delete(w.key));
        setUpCount((n) => Math.max(n - 1, 0));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelSees, isIncognito, pictures, video]);

  // Pictures come already sorted by sortPicks (room, incognito). Each is redrawn as a clean JPEG first.
  async function handleAddPictures(files) {
    if (!files.length || isIncognito) return;
    setPreparing(true);
    try {
      for (const file of files) {
        const prepared = await preparePicture(file);
        setPictures((prev) =>
          prev.length >= MAX_PICTURES
            ? prev
            : [
                ...prev,
                {
                  key: nextId(),
                  id: null, // set once the server holds it
                  blob: prepared.blob,
                  url: URL.createObjectURL(prepared.blob),
                  width: prepared.width,
                  height: prepared.height,
                  bytes: prepared.blob.size,
                  name: file.name, // shown on the chip only; never sent
                },
              ]
        );
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPreparing(false);
    }
  }

  // UP-3: a video becomes up to 8 stills, here in the browser. Only the stills are ever uploaded.
  async function handleAddVideo(file) {
    if (!file || isIncognito) return;
    setPreparing(true);
    try {
      const v = await takeStills(file);
      setVideo({
        key: nextId(),
        name: file.name, // shown on the chip only; never sent
        seconds: v.seconds,
        at: v.at,
        stills: v.stills.map((x) => ({ key: nextId(), id: null, blob: x.blob, url: URL.createObjectURL(x.blob), width: x.width, height: x.height })),
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPreparing(false);
    }
  }

  function handleRemoveVideo() {
    setVideo((v) => {
      if (v) {
        v.stills.forEach((x) => {
          if (x.id) dropPicture(x.id);
          URL.revokeObjectURL(x.url);
        });
      }
      return null;
    });
  }

  // UP-3: the one Upload button (and drag-and-drop, and paste). Each file goes its own way: pictures and
  // videos to the picture path, everything else to the document path. Nothing refused is uploaded.
  async function handleUploadFiles(fileList) {
    const picks = sortPicks(fileList, { pictures: pictures.length, hasVideo: !!video, isIncognito, maxPictures: MAX_PICTURES });
    setErrorMsg(picks.notes.join(" "));
    if (picks.document) await handleDocumentFile(picks.document);
    if (picks.video) await handleAddVideo(picks.video);
    if (picks.pictures.length) await handleAddPictures(picks.pictures);
  }

  function handleRemovePicture(key) {
    setPictures((prev) => {
      const p = prev.find((x) => x.key === key);
      if (p) {
        if (p.id) dropPicture(p.id);
        URL.revokeObjectURL(p.url);
      }
      return prev.filter((x) => x.key !== key);
    });
  }

  // Unsent pictures (and a video's stills) are dropped (on the server too) when you leave the chat or go incognito.
  function clearPictures() {
    handleRemoveVideo();
    setPictures((prev) => {
      prev.forEach((p) => {
        if (p.id) dropPicture(p.id);
        URL.revokeObjectURL(p.url);
      });
      return [];
    });
  }

  function streamIntoMessage(id, fullText) {
    setStreamingMsgId(id);
    stream(fullText, () => setStreamingMsgId(null));
  }

  // Render's free tier sleeps after inactivity — the first request can
  // take 30-60s to wake it. Show a friendly note if a request runs long,
  // instead of leaving the person staring at a plain spinner.
  async function withWakeDetection(promise) {
    const timer = setTimeout(() => setWakingBackend(true), 4000);
    try {
      return await promise;
    } finally {
      clearTimeout(timer);
      setWakingBackend(false);
    }
  }

  // Ensures a conversation exists before saving messages to it.
  // Incognito conversations only ever exist in memory — never call
  // this for them.
  async function ensureConversation(firstMessageText) {
    if (isIncognito) return null; // incognito never persists
    if (conversationId) return conversationId;

    const title = firstMessageText.slice(0, 48) || "New chat";
    const conv = await createConversation(title, activeBoxId);
    setConversationId(conv.id);
    return conv.id;
  }

  // `meta` carries the rich extras (tree/chart, search sources, generated-file
  // preview) so they are still there when this chat is reopened later.
  // Returns a promise of the id in the database (null when saving failed), or nothing for a message that is never saved.
  function persistMessage(convId, role, content, meta = null) {
    if (isIncognito || !convId) return undefined; // never save incognito messages
    return saveMessage(convId, role, content, false, meta).then((row) => row?.id || null).catch((err) => {
      console.warn("Message save failed (non-fatal):", err.message);
      if (err.full) setErrorMsg(err.full); // SEC-2: this chat or the account is full, or there is no plan
      return null;
    });
  }

  function clearActiveDoc() {
    setActiveDoc(null);
    setLastDocAnswer(null);
  }

  function openSettings(section) {
    setSettingsSection(section);
    setSettingsOpen(true);
  }

  function startNewChat() {
    setBoxPanelOpen(false);
    setStarterHint("");
    loadSeqRef.current += 1;
    setMessages([greetingFor(user, "ready when you are. Ask me anything, or upload a file.")]);
    setConversationId(null);
    setIsIncognito(false);
    clearActiveDoc();
    clearPictures();
    setHistoryOpen(false);
  }

  function startIncognitoChat() {
    setBoxPanelOpen(false);
    clearPictures(); // UP-2b: pictures are never used in incognito chats
    loadSeqRef.current += 1;
    const sessionId = `incognito-${nextId()}`;
    setMessages([
      systemMessage(
        vault.isUnlocked
          ? "Enhanced Incognito — your vault is unlocked, so this chat is also saved, encrypted, on this device (never on any server). Lock the vault and it disappears from the screen until you unlock it again."
          : "Enhanced Incognito — this chat stays here in the app for your whole session, but it's never saved to any server. When you're done, you can delete it for good or compress it into a file you keep yourself."
      ),
    ]);
    setConversationId(sessionId);
    setIsIncognito(true);
    clearActiveDoc();
    setIncognitoSessions((prev) => [
      ...prev,
      { id: sessionId, title: `Incognito chat ${prev.length + 1}`, vaulted: vault.isUnlocked },
    ]);
    setHistoryOpen(false);
  }

  function forgetIncognitoSession(sessionId) {
    // Standard Delete (and "saved to a file") also removes it from the vault.
    const session = incognitoSessions.find((s) => s.id === sessionId);
    if (session?.vaulted) vault.deleteSession(sessionId);
    delete incognitoStoreRef.current[sessionId];
    setIncognitoSessions((prev) => prev.filter((s) => s.id !== sessionId));
  }

  // EINCM — Enhanced Incognito Mode: standard delete or compressed save.
  function handleIncognitoStandardDelete() {
    forgetIncognitoSession(conversationId);
    setEincmDialogOpen(false);
    startNewChat();
  }

  async function handleIncognitoCompressedSave() {
    const realMessages = messages.filter((m) => m.type === "text" && !m.isGreeting);
    const session = incognitoSessions.find((s) => s.id === conversationId);
    const title = session?.title || "Incognito chat";

    try {
      const fileContent = await buildCompressedSaveFile(title, realMessages);
      downloadSaveFile(fileContent, title);
      // Once saved to a file, the in-app copy is removed — the file
      // is now the only place this chat exists.
      forgetIncognitoSession(conversationId);
      setEincmDialogOpen(false);
      startNewChat();
    } catch (err) {
      setErrorMsg(`Could not create save file: ${err.message}`);
      setEincmDialogOpen(false);
    }
  }

  // Vault chats leave the screen when the vault locks or is erased.
  function clearVaultedFromScreen() {
    const active = incognitoSessions.find((s) => s.id === conversationId);
    incognitoSessions
      .filter((s) => s.vaulted)
      .forEach((s) => delete incognitoStoreRef.current[s.id]);
    setIncognitoSessions((prev) => prev.filter((s) => !s.vaulted));

    if (active?.vaulted) {
      loadSeqRef.current += 1;
      setMessages([greetingFor(user, "ready when you are. Ask me anything, or upload a file.")]);
      setConversationId(null);
      setIsIncognito(false);
      clearActiveDoc();
    }
  }

  async function handleVaultLock() {
    await vault.lock(); // flushes the last pending save, then drops the key
    clearVaultedFromScreen();
  }

  async function handleVaultErase() {
    await vault.erase(); // errors bubble up to the dialog
    clearVaultedFromScreen();
  }

  async function handleImportFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    setEincmImportError("");

    try {
      const text = await file.text();
      const restored = await parseCompressedSaveFile(text);

      loadSeqRef.current += 1;
      const sessionId = `incognito-${nextId()}`;
      const restoredMessages = restored.messages.map((m) => unpackMessage(m, nextId));

      setMessages([
        systemMessage(
          `Resumed from your saved file "${restored.title}" (originally saved ${new Date(restored.savedAt).toLocaleDateString()}). This is an Enhanced Incognito session — still never saved to any server.`
        ),
        ...restoredMessages,
      ]);
      setConversationId(sessionId);
      setIsIncognito(true);
      clearActiveDoc();
      setIncognitoSessions((prev) => [
        ...prev,
        { id: sessionId, title: restored.title, vaulted: vault.isUnlocked },
      ]);
      setHistoryOpen(false);
    } catch (err) {
      setEincmImportError(err.message);
    } finally {
      if (importFileRef.current) importFileRef.current.value = "";
    }
  }

  async function loadConversation(id, incognito, boxId = null) {
    setBoxPanelOpen(false);
    setHistoryOpen(false);
    const seq = ++loadSeqRef.current;
    clearActiveDoc();
    clearPictures();
    setActiveBoxId(incognito ? null : boxId);

    if (incognito) {
      // Incognito sessions live only in memory: restore this session's own
      // messages from the in-memory store (they were never saved anywhere else).
      setConversationId(id);
      setIsIncognito(true);
      setMessages(
        incognitoStoreRef.current[id] || [systemMessage("This incognito chat is empty — say something to get started.")]
      );
      return;
    }

    setIsIncognito(false);
    setConversationId(id);
    // Show a neutral placeholder right away so the previous chat's messages are
    // never visible (or typed into) while the selected chat is still loading.
    setMessages([systemMessage("Loading this chat…", { isStatus: true })]);

    try {
      const msgs = await getConversationMessages(id);
      if (seq !== loadSeqRef.current) return; // you've moved on to another chat
      if (msgs.length === 0) {
        setMessages([systemMessage("This chat is empty — say something to get started.")]);
        return;
      }
      setMessages(foldRows(msgs.map(messageFromRow)));
      // Exodus step 5: "Shared 2 files with 2 AIs" needs the numbers. Without them the button says "Receipt".
      if (msgs.some((m) => m.meta?.receipt || m.meta?.check?.receipt)) {
        listReceipts(id)
          .then((d) => seq === loadSeqRef.current && setReceiptLines(new Map(d.receipts.map((r) => [r.id, r]))))
          .catch((err) => console.warn("Receipts could not be listed (non-fatal):", err.message));
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setMessages([systemMessage("Couldn't load this chat. Please try again.", { isStatus: true })]);
      setErrorMsg(`Could not load chat: ${err.message}`);
    }
  }

  async function handleSend(overrideText) {
    const text = (typeof overrideText === "string" ? overrideText : input).trim();
    if (!text || loading || searching || generating || pictureBusy) return;

    // UP-2b: pictures go only to a model that reads them, and never with web search or in incognito.
    // UP-3: the same for a video's stills.
    const sending = isIncognito ? [] : pictures;
    const sendingVideo = isIncognito ? null : video;
    const hasVisual = sending.length > 0 || !!sendingVideo;
    if (hasVisual && searchMode) {
      setErrorMsg("Pictures and videos can't be used with web search. Turn search off, or remove them.");
      return;
    }
    if (hasVisual && !modelSees) {
      setErrorMsg(`${currentModel?.label || "This model"} can't read pictures or videos. Pick Qwen4 35B or Kimi K3.1 Pro, or remove them.`);
      return;
    }
    if (sending.some((p) => !p.id) || (sendingVideo && sendingVideo.stills.some((x) => !x.id))) {
      setErrorMsg("Still sending the picture to the server. Try again in a moment.");
      return;
    }

    // a canvas request is asked about in askCanvasAi, together with the canvas
    const toCanvas = canvasTarget && typeof overrideText !== "string" && !searchMode;
    if (!toCanvas && !(await maySend(text))) return;
    if (searchMode) {
      return handleSearchSend(text);
    }

    // Canvas C3: only while the label is in the message box. Attached files stay attached; they are not sent.
    if (canvasTarget && typeof overrideText !== "string") {
      setInput("");
      const id = canvasTarget.kind === "change" ? canvasId : null;
      const worked = await askCanvasAi(text, { id, lang: canvasTarget.lang });
      if (worked) setNewCanvas(false);
      else if (id) setInput((now) => now || text);
      return;
    }

    // UP-3 (Salim: yes): while a document is attached, a typed question goes WITH the document to the
    // document assistant, like the Summarise / Key points chips. A message with pictures or a video goes to the
    // chat instead, and the note below says the document was not used for it.
    if (activeDoc && !hasVisual) {
      return handlePresetTask(text, text, { typed: true });
    }

    const pictureIds = sendingVideo ? sendingVideo.stills.map((x) => x.id) : sending.map((p) => p.id);
    const videoInfo = sendingVideo ? { seconds: sendingVideo.seconds, at: sendingVideo.at } : null;
    const sentId = pushMessage({
      role: "user",
      type: "text",
      content: text,
      ...(sendingVideo
        ? { videoStills: sendingVideo.stills.map((x) => ({ url: x.url })), videoSeconds: sendingVideo.seconds, pictureIds, videoInfo }
        : sending.length
        ? { pictures: sending.map((p) => ({ url: p.url })), pictureIds }
        : {}),
    });
    setPictures([]); // the chips go; the previews stay on the message for this visit
    setVideo(null);
    setInput("");
    setLoading(true);
    setErrorMsg("");

    try {
      const convId = await ensureConversation(text);
      // Only HOW MANY pictures (or THAT there was a video) is saved: never a picture, still, preview or file name.
      savedIdsRef.current.set(sentId, persistMessage(
        convId,
        "user",
        text,
        sendingVideo ? { type: "text", video: 1 } : sending.length ? { type: "text", pictures: sending.length } : null
      ));
      if (activeDoc && hasVisual) {
        pushMessage(systemMessage(
          `${activeDoc.fileName} wasn't used for this message, because it has a ${sendingVideo ? "video" : "picture"}. Ask about the document in a message of its own.`,
          { isStatus: true }
        ));
      }
      await requestReply(text, messages, convId, {}, pictureIds, videoInfo);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Exodus 2c: before a question goes to the AI, look for files of the connected repository that would help and still
  // wait for approval. Resolves to { approved, notes } when there is nothing to ask or the person has chosen, and to null
  // when they left the chat or took the workforce off. Stop rejects it. The server compares names for this.
  async function askForFiles(text, boxId, chat, signal) {
    let got;
    try {
      got = await withWakeDetection(wantedRepoFiles(boxId, text, signal));
    } catch (err) {
      if (signal.aborted) throw err;
      console.warn("Looking for more files failed (non-fatal):", err.message); // the question still goes to the AI
      return { approved: [], notes: [] };
    }
    return chooseFiles(got, boxId, chat, signal);
  }

  // Shows the card and waits for the choice. Also used when the AI itself asks for files (2d).
  async function chooseFiles(got, boxId, chat, signal) {
    if (hereRef.current.chat !== chat || hereRef.current.boxId !== boxId) return null;
    if (!got.files.length) return { approved: [], notes: [] };
    return waitForCard(setFileAsk, { ...got, boxId, chat }, signal);
  }

  async function waitForCard(show, ask, signal) {
    try {
      return await new Promise((resolve, reject) => {
        const stop = () => reject(new DOMException("Stopped", "AbortError"));
        if (signal.aborted) return stop();
        signal.addEventListener("abort", stop, { once: true });
        show({ ...ask, finish: resolve });
      });
    } finally {
      show(null);
    }
  }

  // Exodus step 3b: "Change README.md?" Resolves to true, false, or null when they left the chat. Stop rejects it.
  async function askForChange({ paths, full_name, new: fresh = [] }, boxId, chat, signal) {
    if (hereRef.current.chat !== chat || hereRef.current.boxId !== boxId) return null;
    return waitForCard(setChangeOk, { paths, full_name, fresh, boxId, chat }, signal);
  }

  // Exodus step 3: the AI wants to change files of the connected repository. It writes the change, the card shows every
  // line, and the person decides. Resolves to { content, sent }, or to null when they left the chat. Stop rejects it.
  // receipt = { id, chat }, the one of the question; `asked` = what is known of it so far. The change is one more round in it.
  async function handleChange(change, text, boxId, chat, signal, onLate, receipt, asked) {
    let whole = asked;
    for (;;) {
      let got;
      setChangeJob("Preparing the change…");
      try {
        got = await suggestChange(boxId, { paths: change.paths, task: change.task, message: text, receipt_id: receipt.id, conversation_id: receipt.chat }, signal, (step) => {
          if (step.type === "file") setChangeJob(`Writing the change to ${baseName(step.path)}${step.total > 1 ? ` (${step.n} of ${step.total})` : ""}…`);
          if (step.type === "compare") setChangeJob("Comparing the description with the changed lines…");
        });
      } catch (err) {
        if (err.name !== "AbortError" && (err.status || err.receipt)) err.receipt = joinReceipts(whole, err.receipt);
        throw err;
      } finally {
        setChangeJob(null);
      }
      whole = joinReceipts(whole, got.receipt);
      if (hereRef.current.chat !== chat || hereRef.current.boxId !== boxId) return null;
      if (!got.items.length && !got.changed.length) return { content: changeAnswer({ outcome: "failed", failed: got.failed }), receipt: whole };
      let choice;
      try {
        choice = await new Promise((resolve, reject) => {
          const ask = { ...got, receipt: whole, boxId, chat, full_name: change.full_name, title: change.title, byAi: true };
          const stop = () => { if (!ask.sending) reject(new DOMException("Stopped", "AbortError")); };
          if (signal.aborted) return stop();
          signal.addEventListener("abort", stop, { once: true });
          let left = false;
          ask.finish = (result) => {
            if (left && result?.sent) onLate(result, got.failed, whole); // sent while the person left the chat: the chat still says so
            left = result === null;
            resolve(result);
          };
          setChangeAsk(ask);
        });
      } finally {
        setChangeAsk(null);
      }
      if (!choice) return null;
      if (choice.again) continue;
      if (choice.denied) return { content: got.items.length ? changeAnswer({ outcome: "denied", items: got.items }) : "Nothing was changed, and nothing was sent to GitHub.", receipt: whole };
      return { content: changeAnswer({ outcome: "sent", items: choice.items, failed: got.failed, sent: choice.sent }), sent: choice.sent, receipt: whole };
    }
  }

  // Exodus step 5: the receipt of an answer, for the message on the screen (all of it) and for the saved one (only its id).
  const receiptOf = ({ receipt }) => [receipt ? { receipt } : {}, receipt?.saved ? { receipt: receipt.id } : {}];

  // No answer came, but the text may have left. The server's error says who got it. No status = the connection broke, so
  // nobody knows: then the receipt `asked` ({ id, chat }) can be looked up, if the chat is saved.
  function noteWhoGotIt(err, asked) {
    const got = err?.receipt;
    if (got?.rounds?.some((r) => r.to?.length)) {
      const arrived = got.rounds.some((r) => r.to.some((t) => t.result !== "unreached"));
      pushMessage(systemMessage(arrived ? "No answer came back, but your message was sent." : "No AI could be reached, so nothing was sent.", { isStatus: true, receipt: got }));
    } else if (!err?.status && !err?.fromServer && asked?.chat) {
      pushMessage(systemMessage("The connection was lost, so your message may have been sent.", { isStatus: true, receipt: { id: asked.id } }));
    }
  }

  // Asks /chat for a reply to `text` (with `history` before it), shows it and saves it.
  // Shared by Send and (UP-1a) Regenerate. Stop aborts the wait: the server still
  // finishes and the message still counts, so the note says so plainly. Answers true when there is a reply.
  async function requestReply(text, history, convId, extra = {}, pictureIds = [], videoInfo = null, swap = null) {
    const askMap = askMapNextRef.current;
    askMapNextRef.current = false;
    const controller = new AbortController();
    abortRef.current = controller;
    setStoppable(true);
    const boxId = effectiveBoxId;
    const askedKey = `${boxId}\n${text}`;
    const receipt = { id: crypto.randomUUID(), chat: convId }; // Exodus step 5: one for all rounds of this question
    const receiptNote = convId ? { receipt: { id: receipt.id } } : {}; // incognito: after Stop there is nothing to look up
    const change = { agreed: [], refused: false }; // step 3b: the files they said yes to, or a no
    let stage = "before"; // then "sent", "asking" while the card shows what the AI asked for, "changing" while a change is written or waits
    const stoppedEarly = () => pushMessage(systemMessage("Stopped before the AI was asked, so this message doesn't count toward your limits.", { isStatus: true }));
    const stoppedAsking = () => pushMessage(systemMessage("Stopped before an answer. The AI had read your message to ask for files, so it counts toward your daily limits.", { isStatus: true, ...receiptNote }));
    const keepChoice = (choice) => {
      if (choice.approved.length) {
        approvedForRef.current.set(askedKey, [...new Set([...(approvedForRef.current.get(askedKey) || []), ...choice.approved])]);
      }
      choice.notes.forEach((note) => pushMessage(systemMessage(note, { isStatus: true })));
    };
    const askTheAi = async (mayAsk) => {
      let begun;
      const first = new Promise((resolve) => { begun = resolve; }); // a server that says something is awake
      const asking = sendMessage(history, text, boxId, selectedModel, selectedThinking, controller.signal, pictureIds, videoInfo, askMap, approvedForRef.current.get(askedKey), mayAsk, showThinking, change, receipt, (step) => {
        begun();
        setLive((now) => nextLive(now, step, messages[0]?.id));
      });
      let got;
      try {
        await withWakeDetection(Promise.race([first, asking]));
        got = await asking;
      } finally {
        setLive(null);
      }
      if (got.trial_left !== null && got.trial_left !== undefined) {
        setFrontierInfo((f) => (f ? { ...f, trial_left: got.trial_left } : f));
        if (got.trial_left <= 0) setSelectedModel("auto"); // trial used up: back to the free chain
      }
      return got;
    };
    try {
      if (boxId) {
        const choice = await askForFiles(text, boxId, convId, controller.signal);
        if (!choice) {
          if (hereRef.current.chat === convId) stoppedEarly();
          return;
        }
        keepChoice(choice);
        // Step 3b: a message that asks for a change gets the question "Change README.md?" before the AI reads it.
        const before = agreedRef.current?.key === `${convId}\n${boxId}` ? agreedRef.current.paths : [];
        agreedRef.current = null;
        let wants = { paths: [] };
        try {
          wants = await asksForChange(boxId, text, controller.signal);
        } catch (err) {
          if (controller.signal.aborted) throw err;
          console.warn("Looking for a change failed (non-fatal):", err.message); // the AI can still ask for it itself
        }
        if (wants.off) {
          pushMessage(systemMessage(wants.off, { isStatus: true }));
          return;
        }
        if (wants.paths.every((p) => before.includes(p))) change.agreed = before; // the answer to what the AI asked back
        else {
          const yes = await askForChange(wants, boxId, convId, controller.signal);
          if (yes === null) {
            if (hereRef.current.chat === convId) stoppedEarly();
            return;
          }
          if (yes) change.agreed = wants.paths;
          else change.refused = true;
        }
      }
      stage = "sent";
      // Exodus 2d: once per question the AI may ask for files instead of answering. Then the person chooses, and the
      // question goes out again, this time for the answer.
      let data = await askTheAi(!!boxId && !pictureIds.length);
      if (data.need) {
        stage = "asking";
        const choice = await chooseFiles(data.need, boxId, convId, controller.signal);
        if (!choice) {
          if (hereRef.current.chat === convId) stoppedAsking();
          return;
        }
        keepChoice(choice);
        stage = "sent";
        data = await askTheAi(false);
      }
      // The AI asks for a change they have not said yes to: a new file, or words the app does not recognise.
      if (data.change && !data.change.paths.every((p) => change.agreed.includes(p))) {
        stage = "changing";
        const yes = await askForChange(data.change, boxId, convId, controller.signal);
        if (yes === null) return;
        if (!yes) {
          Object.assign(change, { agreed: [], refused: true });
          stage = "sent";
          data = await askTheAi(false);
        }
      }
      if (data.change) {
        stage = "changing";
        const provider = providerTag(data);
        const done = await handleChange(data.change, text, boxId, convId, controller.signal, ({ sent, items }, failed, whole) => {
          persistMessage(convId, "assistant", changeAnswer({ outcome: "sent", items, failed, sent }), { type: "text", provider, sent, ...receiptOf({ receipt: whole })[1] });
        }, receipt, data.receipt);
        if (!done) return;
        const card = done.sent ? { sent: done.sent } : {};
        const [shownReceipt, savedReceipt] = receiptOf(done);
        deliverAnswer(convId, { content: done.content, provider, ...card, ...shownReceipt, ...extra }, { provider, ...card, ...savedReceipt, ...(extra.regenerated ? { regenerated: true } : {}) }, swap);
        return true;
      }
      if (change.agreed.length && /\?\s*$/.test(data.reply)) agreedRef.current = { key: `${convId}\n${boxId}`, paths: change.agreed };
      deliverAnswer(convId, {
        content: data.reply,
        provider: providerTag(data),
        structure: data.structure || null,
        ...(data.trace ? { trace: data.trace } : {}), // IM-5a: the answer trace
        ...receiptOf(data)[0],
        ...extra,
      }, {
        provider: providerTag(data),
        ...(data.structure ? { structure: data.structure } : {}),
        ...(data.trace ? { trace: data.trace } : {}), // IM-5a: saved so a reopened chat shows it too
        ...receiptOf(data)[1],
        ...(extra.regenerated ? { regenerated: true } : {}),
      }, swap, data.thoughts);
      // A plain note when the answer used a lower level than the one picked (a daily limit, or Max on a free model).
      // It is a status line: never saved, never sent to the AI.
      if (data.thinking_note) pushMessage(systemMessage(data.thinking_note, { isStatus: true }));
      if (data.images_note) pushMessage(systemMessage(data.images_note, { isStatus: true })); // UP-2b: daily picture limit
      return true;
    } catch (err) {
      if (err?.name === "AbortError" && stage !== "sent") {
        if (stage === "asking") stoppedAsking();
        else if (stage === "changing") pushMessage(systemMessage("Stopped. Nothing was sent to GitHub. The AI had read your message, so it counts toward your daily limits.", { isStatus: true, ...receiptNote }));
        else stoppedEarly();
        return;
      }
      if (err?.name === "AbortError") {
        pushMessage(systemMessage(
          `Stopped. ${swap ? "Nothing was replaced" : "The answer was not shown"}, but this message still counts toward your daily limits (and a trial message, if you picked a trial model).`,
          { isStatus: true, ...receiptNote }
        ));
        return false;
      }
      if (err?.status === 402) {
        // Frontier trial is used up: stop offering it and fall back to the free chain.
        setFrontierInfo((f) => (f ? { ...f, trial_left: 0 } : f));
        setSelectedModel("auto");
      }
      // Exodus step 5: no answer, but the text may have left. No status = the connection broke, so nobody knows.
      if ((stage === "sent" || stage === "changing") && hereRef.current.chat === convId) noteWhoGotIt(err, receipt);
      throw err;
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setStoppable(false);
    }
  }

  // UP-1a starter pills on an empty chat. None of them sends anything by itself.
  const [starterHint, setStarterHint] = useState("");
  function focusInput() {
    setTimeout(() => document.querySelector(".chat-input")?.focus(), 0);
  }
  // Each pill starts clean: the tool of a pill pressed before it is switched off. An example is selected, so typing
  // replaces it.
  function startWith(tool, text = "", hint = "", example = true) {
    setSearchMode(tool === "search");
    setNewCanvas(tool === "canvas");
    setImageOpen(tool === "image");
    setStarterHint(hint);
    if (text) setInput(text);
    if (tool === "image") return;
    setTimeout(() => {
      const box = document.querySelector(".chat-input");
      if (!box) return;
      box.focus();
      if (text) box.setSelectionRange(example ? 0 : text.length, text.length);
    }, 0);
  }
  // `example`: fills in a text to start from. The others press a button that NeoXA and AcentXE show anyway on a computer.
  const starters = [
    {
      id: "sheet",
      example: true,
      icon: "table",
      label: "Build a spreadsheet",
      title: "Fills in an example request; edit it, then press the spreadsheet button",
      onClick: () => startWith(
        "sheet",
        "A monthly budget for a small team, with income, costs and a total for each month",
        isMobile
          ? "Type your own request or keep this one, then press + and choose Create a spreadsheet."
          : "Type your own request or keep this one, then press the spreadsheet button next to the message box."
      ),
    },
    ...(!isIncognito
      ? [{
          id: "canvas",
          example: true,
          icon: "canvas",
          label: "Build a web page",
          title: "Fills in an example; the AI builds the page in a canvas next to the chat",
          onClick: () => startWith(
            "canvas",
            "A study timer with 25 minutes of work and 5 minutes of break",
            "Type your own request or keep this one, then send it. The page opens in a canvas."
          ),
        }]
      : []),
    {
      id: "search",
      icon: "search",
      label: "Search the web",
      title: "Turns on web search for your next message",
      onClick: () => startWith("search", "", "Web search is on. Type what you want to find, then send it."),
    },
    ...(!isIncognito
      ? [{
          id: "image",
          icon: "image",
          label: "Create an image",
          title: "Opens the picture settings next to the message box",
          onClick: () => startWith("image"),
        }]
      : []),
    {
      id: "workforce",
      icon: "workforce",
      label: "Ask a workforce",
      title: "Opens your workforces: chat with your own files",
      onClick: () => {
        setStarterHint("");
        openWorkforce(null);
      },
    },
    {
      id: "code",
      example: true,
      icon: "code",
      label: "Explain some code",
      title: "Fills in a starter; paste your code after it",
      onClick: () => startWith(
        "code", "Explain this code step by step and point out any bugs:\n\n", "Paste your code under the first line, then send it.", false
      ),
    },
  ];

  // UP-1a Stop: while waiting, drop the wait; while typing out, show the rest at once.
  function handleStop() {
    if (abortRef.current) abortRef.current.abort();
    else if (streamingMsgId) finish();
  }

  // Asks a question again: Regenerate (`edited` left out) replaces the answer `target`, an edit replaces the message
  // `target` and everything after it. `asked` = the message with the question. Answers true when there is a new answer.
  async function askAgain(target, asked, edited) {
    const isEdit = edited !== undefined;
    const text = isEdit ? edited : asked.content;
    // UP-3: a question about the attached document is asked again of the document assistant, with the whole document.
    if (asked.docTask && !activeDoc) {
      setErrorMsg("Attach the document again to ask this again.");
      return false;
    }
    // UP-2b: a picture is held for 10 minutes, so it can be sent again (it counts again). After that the server says
    // it has expired. In a reopened chat it is gone, and an answer without it must not replace the good one.
    if (asked.picturesNotStored || asked.videoNotStored) {
      setErrorMsg("The picture or video of this message isn't stored. Attach it again in a new message.");
      return false;
    }
    const ids = Array.isArray(asked.pictureIds) ? asked.pictureIds : [];
    if (ids.length && !modelSees) {
      setErrorMsg(`${currentModel?.label || "This model"} can't read pictures. Pick Qwen4 35B or Kimi K3.1 Pro to ask this again.`);
      return false;
    }
    setLoading(true);
    setErrorMsg("");
    setReplacing({ id: target.id, ...(isEdit ? { text } : {}) });
    try {
      const at = messages.indexOf(target);
      // The row to replace. If the message itself was never saved, an edit cuts at the first saved one after it.
      let saved = await savedIdOf(target);
      for (let i = at + 1; isEdit && !saved && i < messages.length; i++) {
        if (!messages[i].isGreeting) saved = await savedIdOf(messages[i]);
      }
      const swap = {
        ids: [target.id, saved],
        replaces: saved,
        ...(isEdit
          ? {
              user: { ...asked, id: nextId(), content: text, older: undefined, ...(asked.docTask ? { docTask: text } : {}) },
              userMeta: asked.videoInfo ? { video: 1 } : ids.length ? { pictures: ids.length } : {},
            }
          : {}),
      };
      const extra = isEdit ? {} : { regenerated: true };
      const convId = isEdit ? await ensureConversation(text) : isIncognito ? null : conversationId;
      if (asked.docTask) {
        await answerFromDocument(convId, isEdit ? text : asked.docTask, null, extra, swap);
        return true;
      }
      return await requestReply(text, messages.slice(0, messages.indexOf(asked)), convId, extra, ids, asked.videoInfo || null, swap);
    } catch (err) {
      setErrorMsg(err.message);
      return false;
    } finally {
      setReplacing(null); // after a failure the old one is back
      setLoading(false);
    }
  }

  // UP-1a Regenerate: the new answer takes the place of the old one.
  async function handleRegenerate(replyId) {
    if (loading || searching || generating) return;
    const idx = messages.findIndex((m) => m.id === replyId);
    let u = idx - 1;
    while (u >= 0 && !(messages[u].role === "user" && messages[u].type === "text")) u--;
    if (idx < 0 || u < 0) return;
    await askAgain(messages[idx], messages[u]);
  }

  async function handleEditSend(id, text) {
    if (loading || searching || generating) return;
    const target = messages.find((m) => m.id === id);
    if (!target || !(await maySend(text))) return;
    setEditing(null);
    const worked = await askAgain(target, target, text);
    if (!worked) setEditing({ id, text }); // the words are not lost
  }

  async function handleSearchSend(query) {
    pushMessage({ role: "user", type: "text", content: `🔍 ${query}` });
    setInput("");
    setSearching(true);
    setErrorMsg("");

    const receipt = { id: crypto.randomUUID(), chat: null }; // Exodus step 5
    let asked = false;
    try {
      const convId = await ensureConversation(query);
      persistMessage(convId, "user", `🔍 ${query}`);

      receipt.chat = convId;
      asked = true;
      const data = await withWakeDetection(runWebSearch(query, receipt, selectedModel, selectedThinking));
      const [shownReceipt, savedReceipt] = receiptOf(data);

      const saving = persistMessage(convId, "assistant", data.answer, {
        type: "search-card",
        sources: data.sources,
        warning: data.warning,
        provider: providerTag(data),
        ...savedReceipt,
      });
      pushMessage({
        role: "assistant",
        type: "search-card",
        content: data.answer,
        sources: data.sources,
        warning: data.warning,
        provider: providerTag(data),
        saving, // Verify mode: "Check this answer" waits for the id
        ...shownReceipt,
      });
      if (data.note) pushMessage(systemMessage(data.note, { isStatus: true }));
    } catch (err) {
      if (asked) noteWhoGotIt(err, receipt);
      setErrorMsg(err.message);
    } finally {
      setSearching(false);
    }
  }

  // Exodus: a document with keys or passwords in it. The person chooses: hide those lines, leave the file out, or keep
  // it as it is (maySend then asks again before the AI gets it). Answers { text, hidden }, or null = left out.
  async function checkDocument(text, name, stillHere) {
    const { flags, text: safe, canHide } = hideSecrets(text);
    const n = flags.length;
    if (!n) return { text, hidden: 0 };
    const shown = flags.slice(0, 5).map((f) => `Line ${f.line}: ${f.label}`).join("\n");
    const answer = await confirmDialog({
      title: n === 1 ? "One line looks like a key or password" : `${n} lines look like keys or passwords`,
      message: `${name}\n${shown}${n > 5 ? `\nand ${n - 5} more` : ""}\n\n${stillHere ? "The file has not left this device. " : ""}The AI has not seen it. ${canHide
        ? "A hidden line is replaced with \"[line hidden by Exodus]\"; the rest stays the same."
        : "Too much of this file is flagged to hide it line by line, so it is better to leave it out."}`,
      cancelLabel: "Leave it out",
      cancelIsBest: !canHide,
      extraLabel: canHide ? "Keep it as it is" : null,
      confirmLabel: canHide ? (n === 1 ? "Hide the line" : "Hide the lines") : "Keep it as it is",
      danger: false,
    });
    if (!answer) return null;
    return canHide && answer === true ? { text: safe, hidden: n } : { text, hidden: 0 };
  }

  // UP-3: a document from the Upload button. The server reads its text (PDF, Word, PowerPoint, Excel, text, code)
  // and keeps nothing; the text lives in this browser for this chat. Errors don't wipe the notes about other files.
  async function handleDocumentFile(file) {
    if (!file) return;
    const plain = isPlainText(file.name);
    let hidden = 0;
    try {
      if (plain) { // checked before it leaves this device
        const checked = await checkDocument(await file.text(), file.name, true);
        if (!checked) return;
        hidden = checked.hidden;
        if (hidden) file = new File([checked.text], file.name, { type: file.type });
      }
      setUploading(true);
      const data = await withWakeDetection(uploadDocument(file));
      if (!plain) { // the text of a PDF or an Office file is known only now
        const checked = await checkDocument(data.text, file.name, false);
        if (!checked) return;
        hidden = checked.hidden;
        data.text = checked.text;
      }
      setActiveDoc({ text: data.text, fileName: file.name, truncated: data.truncated, kind: data.kind || null });
      setLastDocAnswer(null); // fresh document, no prior context yet
      pushMessage({
        role: "assistant",
        type: "doc-card",
        content: file.name,
        docMeta: `${data.kind ? `${kindLabel(data.kind)} · ` : ""}${data.text.length.toLocaleString()} characters${
          data.truncated ? " · cut to fit" : ""
        }${hidden ? ` · ${hidden} line${hidden === 1 ? "" : "s"} hidden` : ""}`,
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setUploading(false);
    }
  }

  // The document assistant answers `task` about the attached document. `prior` = its last answer, so a follow-up
  // does not resend the whole document (the server asks for it again only when it needs it).
  async function answerFromDocument(convId, task, prior, extra = {}, swap = null) {
    const receipt = { id: crypto.randomUUID(), chat: convId }; // Exodus step 5
    const data = await withWakeDetection(runAgentTask(activeDoc.text, task, prior, receipt)).catch((err) => {
      noteWhoGotIt(err, receipt);
      throw err;
    });
    const [shownReceipt, savedReceipt] = receiptOf(data);
    setLastDocAnswer(data.result);
    // fromDoc: this answer was written from the attached document (not saved)
    deliverAnswer(convId, { content: data.result, provider: data.provider, fromDoc: true, ...shownReceipt, ...extra }, { provider: data.provider, ...savedReceipt, ...extra }, swap);
  }

  // A chip on the document card (Summarise, Key points, ...) or, since UP-3, a question you typed.
  async function handlePresetTask(task, label, { typed = false } = {}) {
    if (!activeDoc || loading) return;
    if (!(await maySend(activeDoc.text, null, activeDoc.fileName))) return;
    const sentId = pushMessage({ role: "user", type: "text", content: label, docTask: task });
    if (typed) setInput("");
    setLoading(true);
    setErrorMsg("");

    try {
      const convId = await ensureConversation(label);
      savedIdsRef.current.set(sentId, persistMessage(convId, "user", label));
      await answerFromDocument(convId, task, lastDocAnswer);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Excel / PowerPoint generation — plans content as structured JSON,
  // shows a preview card in chat, and offers a real downloadable file.
  async function handleGenerateDocument(docType) {
    const requestText = input.trim();
    if (!requestText || generating) return;
    if (!(await maySend(requestText))) return;

    const label = docType === "pptx" ? "🎯 Create a presentation" : "📊 Create a spreadsheet";
    pushMessage({ role: "user", type: "text", content: `${label}: "${requestText}"` });
    setInput("");
    setGenerating(true);
    setErrorMsg("");

    const receipt = { id: crypto.randomUUID(), chat: null }; // Exodus step 5
    let asked = false;
    try {
      const convId = await ensureConversation(requestText);
      persistMessage(convId, "user", `${label}: ${requestText}`);

      receipt.chat = convId;
      asked = true;
      const data = await withWakeDetection(planDocument(requestText, docType, receipt));
      const { plan, provider } = data;
      const [shownReceipt, savedReceipt] = receiptOf(data);

      pushMessage({
        role: "assistant",
        type: "doc-gen-card",
        content: plan.title || "Untitled",
        docType,
        plan,
        provider,
        ...shownReceipt,
      });

      persistMessage(convId, "assistant", plan.title || "Untitled", {
        type: "doc-gen-card",
        docType,
        plan,
        provider,
        ...savedReceipt,
      });
    } catch (err) {
      if (asked) noteWhoGotIt(err, receipt);
      setErrorMsg(err.message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleDownloadGenerated(plan, docType) {
    try {
      await downloadGeneratedFile(plan, docType);
    } catch (err) {
      setErrorMsg(`Could not download file: ${err.message}`);
    }
  }

  // After "Reset data" in Settings, clear what is on screen, so a deleted chat
  // and its box don't linger and new messages don't try to save into a chat
  // that no longer exists. (Incognito chats are local, so they are left alone.)
  useEffect(() => {
    function onDataReset() {
      abortRef.current?.abort();
      forgetSavers(); // the canvases are gone too
      setActiveBoxId(null);
      if (!isIncognito) startNewChat();
    }
    window.addEventListener("mychat4:data-reset", onDataReset);
    return () => window.removeEventListener("mychat4:data-reset", onDataReset);
  }, [isIncognito, user?.id]);

  // Attach (boxId) or detach (null) a box. If this chat already exists on the
  // server the link is saved there; otherwise it is saved when the chat is created.
  async function handleAttachBox(boxId) {
    const previous = activeBoxId;
    setActiveBoxId(boxId);
    setErrorMsg("");
    if (conversationId && !isIncognito) {
      try {
        await updateConversation(conversationId, { box_id: boxId });
      } catch (err) {
        setActiveBoxId(previous);
        setErrorMsg(`Could not update this chat's workforce: ${err.message}`);
      }
    }
  }

  // From the Workforce page: leave it for a blank chat that uses this workforce, and send the typed message.
  function handleUseWorkforce(boxId, text, opts = {}) {
    startNewChat();
    setSearchMode(false);
    setActiveBoxId(boxId);
    askMapNextRef.current = !!(text && opts.askMap); // IM-5a: sent with the workforce map
    if (text) setPendingText(text);
  }

  // Runs one render AFTER the state above has settled, so the message is sent with the workforce attached.
  useEffect(() => {
    if (!pendingText || !activeBoxId || isIncognito) return;
    const text = pendingText;
    setPendingText(null);
    handleSend(text);
  }, [pendingText, activeBoxId]);

  // Open the Workforce page: on one workforce (boxId) or on the list (null).
  function openWorkforce(boxId, spotlight = null) {
    setBoxSpotlight(spotlight);
    setBoxPanelTarget(boxId || null);
    setBoxPanelOpen(true);
  }

  // IM-5a: "Show in graph" under a workforce answer opens that workforce's graph with the files and lines
  // the answer used lit up. Back to the answer returns to this chat as it was.
  function showAnswerInGraph(trace) {
    const spot = spotlightFrom(trace);
    if (spot.boxId) openWorkforce(spot.boxId, spot);
  }

  // Opening a recent chat from the Workforce page.
  function handleOpenWorkforceChat(chatId, boxId) {
    loadConversation(chatId, false, boxId);
  }

  // Canvas C4: "Open in canvas" beside a workforce file. The server makes a chat with that workforce, or gives the chat
  // and the canvas the file already has. An error is shown on the Workforce page.
  async function openFileInCanvas(boxId, fileId) {
    const done = await openBoxFileInCanvas(boxId, fileId);
    loadConversation(done.conversation_id, false, boxId);
    showCanvas(done.conversation_id, done.id);
  }

  function handleBoxDeleted(boxId) {
    if (activeBoxId === boxId) setActiveBoxId(null);
  }

  // Load the model list for the logged-in person. Free picks are remembered on this
  // device; Frontier is never remembered, so a metered model is always a deliberate choice.
  useEffect(() => {
    setModels([]);
    setFrontierInfo(null);
    setSelectedModel("auto");
    setSelectedThinking("low");
    setServer("");
    if (!user?.id) return;
    let cancelled = false;
    let timer = null;
    let pause = 3000;
    const started = Date.now();
    const late = () => !cancelled && setServer(Date.now() - started > 180000 ? "down" : "waking");
    const slow = setInterval(late, 6000);
    // The server sleeps when nobody uses it, and waking can take minutes. Until it answers this asks again and again,
    // so the page is never stuck without its models. Each try gets a time limit, because a request can hang.
    const load = () => listModels(AbortSignal.timeout(45000))
      .then((d) => {
        if (cancelled) return;
        clearInterval(slow);
        setServer("");
        const list = d.models || [];
        setModels(list);
        setFrontierInfo(d.frontier || null);
        try {
          const saved = localStorage.getItem("mychat4_model");
          if (saved && list.some((m) => m.id === saved && m.tier !== "frontier")) setSelectedModel(saved);
        } catch {
          // storage unavailable: stay on Auto
        }
      })
      .catch((err) => {
        console.warn("Model list unavailable (non-fatal):", err.message);
        if (cancelled) return;
        if (err.status && err.status < 500) { // the server is awake and says no; asking again would not help
          clearInterval(slow);
          setServer("");
          return;
        }
        late();
        timer = setTimeout(load, pause);
        pause = Math.min(pause * 1.6, 20000);
      });
    load();
    return () => {
      cancelled = true;
      clearInterval(slow);
      clearTimeout(timer);
    };
  }, [user?.id, serverTry]);

  // The level must be one the chosen model offers. If not (a different model, or the trial ran out), step DOWN to the
  // nearest one it does offer, the same rule the server uses.
  useEffect(() => {
    const order = ["low", "mid", "high", "max"];
    const cur = models.find((m) => m.id === selectedModel) || models[0];
    if (!cur || !Array.isArray(cur.thinking)) return;
    const offered = levelsOf(cur, showThinking);
    if (offered.includes(selectedThinking)) return;
    for (let i = order.indexOf(selectedThinking); i >= 0; i--) {
      if (offered.includes(order[i])) {
        setSelectedThinking(order[i]);
        return;
      }
    }
    setSelectedThinking("low");
  }, [models, selectedModel, selectedThinking, showThinking]);

  function handleSelectModel(id) {
    setSelectedModel(id);
    const m = models.find((x) => x.id === id);
    try {
      if (m && m.tier !== "frontier") localStorage.setItem("mychat4_model", id);
    } catch {
      // ignore
    }
  }

  // SU-3 images: the panel is opened and closed here; the card in the chat owns the progress and the picture.
  function handleImageStarted(info) {
    const id = pushMessage({ role: "assistant", type: "image-card", content: "Image", job: info });
    setImageBusyId(id);
    setImageOpen(false);
  }

  function handleImageSettled(messageId) {
    setImageBusyId((cur) => (cur === messageId ? null : cur));
  }

  // Images are never made in incognito chats, and a picture whose chat was left stops counting as running.
  useEffect(() => {
    if (isIncognito) setImageOpen(false);
  }, [isIncognito]);
  useEffect(() => {
    if (imageBusyId && !messages.some((m) => m.id === imageBusyId)) setImageBusyId(null);
  }, [messages, imageBusyId]);

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  const neoChats = useNeoChats(neo, user?.id, conversationId, historyOpen);
  useNeoKeys(neo && !!user, { onSearch: () => setCommandOpen((o) => !o), onNew: () => { setCommandOpen(false); setSettingsOpen(false); startNewChat(); setTimeout(() => document.querySelector(".chat-input")?.focus(), 0); } });

  // While Supabase checks for an existing session (e.g. on page load),
  // show nothing rather than flashing the login screen unnecessarily.
  if (authLoading) {
    return (
      <div style={{ background: "var(--ground)", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: "var(--text-muted)", fontSize: 13, fontFamily: "var(--font-ui)" }}>Loading…</div>
      </div>
    );
  }

  // No logged-in user — show the login/signup screen instead of the app.
  if (!user) {
    return <AuthScreen />;
  }

  const showShared = isIncognito || !conversationId ? null : () => setSharedOpen(conversationId);

  // KashirAX shows one sheet at a time: the chat, My chats, the workforces or the settings.
  const ownPages = neo || acent; // Usage and Account are pages of their menu
  const page = settingsOpen
    ? settingsSection === "account" || (ownPages && settingsSection === "about") ? "account" : ownPages && ["usage", "limits"].includes(settingsSection) ? "usage" : "look"
    : historyOpen ? "history" : boxPanelOpen ? "workforces" : isIncognito ? "incognito" : "chat";
  const goTo = (show) => () => {
    setSettingsOpen(false);
    setHistoryOpen(false);
    show();
  };
  const backToChat = () => (page === "incognito" ? startNewChat() : setBoxPanelOpen(false));
  const kashirNav = {
    page,
    onNew: goTo(startNewChat),
    onChat: goTo(backToChat),
    onHistory: goTo(() => setHistoryOpen(true)),
    onWorkforces: goTo(() => openWorkforce(null)),
    onIncognito: goTo(() => (isIncognito && page !== "incognito" ? setBoxPanelOpen(false) : startIncognitoChat())),
    onLook: goTo(() => openSettings("appearance")),
    onAccount: goTo(() => openSettings("account")),
  };

  // "My chats" only offers what the menu on the same screen doesn't have already.
  const historyTools = isMobile
    ? kashir ? ["incognito", "import"] : ["incognito", "workforces", "import", "settings"]
    : kashir || acent ? ["import"] : [];

  // NeoXA: the tabs, the menu's recent chats, and the answer whose record is shown (the newest one, or the one asked for)
  const openChat = (c) => goTo(() => loadConversation(c.id, false, c.box_id || null))();
  const tabChats = neoChats.tabs
    .map((id) => {
      const saved = neoChats.list.find((c) => c.id === id);
      const secret = incognitoSessions.find((s) => s.id === id);
      if (!saved && !secret && id !== conversationId) return null; // deleted, or not known yet
      return { id, title: saved?.title || secret?.title || "This chat", secret: !!secret, box_id: saved?.box_id, on: id === conversationId };
    })
    .filter(Boolean);
  const openTab = (id) => {
    const t = tabChats.find((x) => x.id === id);
    if (t) loadConversation(id, t.secret, t.box_id || null);
  };
  function closeTab(id) {
    const i = tabChats.findIndex((t) => t.id === id);
    const next = tabChats[i + 1] || tabChats[i - 1];
    neoChats.close(id);
    if (id !== conversationId) return;
    if (next) openTab(next.id);
    else startNewChat();
  }
  const canSide = neo && wide && !canvasId && (page === "workforces" || (["chat", "incognito"].includes(page) && messages.some((m) => m.role === "user")));
  const showSide = canSide && appearance.answerRecord !== "hidden";
  const showRecord = showSide && page !== "workforces";
  const canMenu = wide && (!canvasId || boxPanelOpen); // narrower, or beside a canvas, the menu is always icons
  const answers = shown.filter((m) => m.role === "assistant" && !m.isGreeting && m.provider && (m.type === "text" || m.type === "search-card"));
  const lastAnswer = answers[answers.length - 1]?.id || null;
  const recordId = recordPick?.last === lastAnswer && answers.some((m) => m.id === recordPick.id) ? recordPick.id : lastAnswer;
  const recordColumn = { host: showRecord ? recordHost : null, shown: recordId, show: (id) => setRecordPick({ id, last: lastAnswer }) };
  const goCommand = {
    chat: openChat,
    newChat: goTo(startNewChat),
    newWith: (id) => goTo(() => handleUseWorkforce(id, ""))(),
    workforce: (id) => goTo(() => openWorkforce(id))(),
    workforces: goTo(() => openWorkforce(null)),
    incognito: goTo(startIncognitoChat),
    incognitoOn: isIncognito,
    settings: (section) => goTo(() => openSettings(section))(),
    tool: (tool) => goTo(() => { setBoxPanelOpen(false); startWith(tool); })(),
  };

  return (
    <div className="app-root" data-page={page} data-menu={neo && !isMobile && (!canMenu || appearance.neoMenu === "icons") ? "icons" : undefined}>
      <Backdrop busy={loading || searching || generating} />

      <div className={`app-shell ${canvasId ? "cv-open" : ""}`}>
        {!isMobile && neo && <NeoHead page={page} canMenu={canMenu} canSide={canSide} onSearch={() => setCommandOpen(true)} onLook={kashirNav.onLook} />}
        {!isMobile && neo && (
          <NeoNav
            page={page}
            recent={neoChats.list.filter((c) => !neoChats.tabs.includes(c.id)).slice(0, 5)}
            onOpenChat={openChat}
            onNew={kashirNav.onNew}
            onHistory={goTo(() => { setBoxPanelOpen(false); setHistoryOpen(true); })} // closing the list shows the chat again
            onWorkforces={kashirNav.onWorkforces}
            onIncognito={kashirNav.onIncognito}
            onUsage={goTo(() => openSettings("usage"))}
            onAccount={kashirNav.onAccount}
            importFileRef={importFileRef}
            onImportFile={handleImportFile}
          />
        )}
        {!isMobile && kashir && <KashirMenu {...kashirNav} />}
        {!isMobile && acent && (
          <AcentHead
            {...kashirNav}
            onHistory={goTo(() => { setBoxPanelOpen(false); setHistoryOpen(["chat", "incognito"].includes(page)); })} // from another page: back to the chat
            onUsage={goTo(() => openSettings("usage"))}
          />
        )}
        {acent && roomy && !canvasId && ["chat", "incognito"].includes(page) && <AcentMap messages={shown} />}
        {!isMobile && !kashir && !neo && !acent && (
          <HistoryRail
            isIncognito={isIncognito}
            importFileRef={importFileRef}
            onOpenHistory={() => setHistoryOpen(true)}
            onNewChat={startNewChat}
            onStartIncognito={startIncognitoChat}
            onImportFile={handleImportFile}
            onOpenSettings={openSettings}
            onOpenBoxes={() => openWorkforce(null)}
          />
        )}

        <div className={`main ${boxPanelOpen ? "wf-open" : ""}`}>
          <BoxPanel
            open={boxPanelOpen}
            onClose={startNewChat}
            activeBoxId={effectiveBoxId}
            onUse={handleUseWorkforce}
            onOpenChat={handleOpenWorkforceChat}
            onOpenFile={openFileInCanvas}
            openTo={boxPanelTarget}
            spotlight={boxSpotlight}
            onClearSpotlight={() => setBoxSpotlight(null)}
            onBackToChat={() => setBoxPanelOpen(false)}
            onBoxDeleted={handleBoxDeleted}
            githubBack={githubBack}
            onGithubBackDone={() => setGithubBack(null)}
            sideHost={showSide && page === "workforces" ? accessHost : null}
          />
          {isMobile ? (
            <MobileTopBar
              isIncognito={isIncognito}
              onEndIncognito={() => setEincmDialogOpen(true)}
              onOpenHistory={() => setHistoryOpen(true)}
              onNewChat={startNewChat}
              onSearch={neo ? () => setCommandOpen(true) : null}
              boxAttached={!!effectiveBoxId}
              onDetachBox={() => handleAttachBox(null)}
              onOpenBox={() => openWorkforce(effectiveBoxId)}
              activeDoc={activeDoc}
              onClearDoc={clearActiveDoc}
            />
          ) : (
            <TopBar
              isIncognito={isIncognito}
              onEndIncognito={() => setEincmDialogOpen(true)}
              boxAttached={!!effectiveBoxId}
              onDetachBox={() => handleAttachBox(null)}
              onOpenBox={() => openWorkforce(effectiveBoxId)}
              activeDoc={activeDoc}
              onClearDoc={clearActiveDoc}
            />
          )}

          {server && (
            <div className="server-note" role="status">
              <span>
                {server === "down"
                  ? "The server still doesn't answer. This page keeps trying by itself. Your chats and files are safe."
                  : "The server is waking up, which can take a few minutes. This page continues by itself as soon as it answers."}
              </span>
              <button type="button" className="cv-btn" onClick={() => setServerTry((n) => n + 1)}>Try now</button>
            </div>
          )}

          {user && <PlanGate key={user.id} userId={user.id} retry={serverTry} />}

          {!isMobile && neo && <NeoTabs tabs={conversationId ? tabChats : [...tabChats, { id: "new", title: "New chat", on: true }]} onOpen={openTab} onClose={(id) => (id === "new" ? tabChats.length && openTab(tabChats[tabChats.length - 1].id) : closeTab(id))} />}

          <CanvasStrip canvases={canvases} openId={canvasId} onOpen={(id) => showCanvas(canvasChat, id)} />

          <ReceiptLines.Provider value={receiptLines}>
          <ShowShared.Provider value={showShared}>
          <RecordColumn.Provider value={recordColumn}>
          <OpenInCanvas.Provider value={isIncognito ? null : openCodeInCanvas}>
          <CanvasCards.Provider
            value={{
              items: canvases,
              loaded: canvasList.chat === canvasChat && !!canvasList.loaded,
              onOpen: (id) => showCanvas(canvasChat, id),
              onChanges: (id, version) => { showCanvas(canvasChat, id); setCanvasChanges({ id, version }); },
            }}
          >
          <MessageList
            hero={isMobile || neo}
            models={models}
            messages={shown}
            thoughts={thoughts}
            scrollKey={messages}
            streamingMsgId={streamingMsgId}
            displayed={displayed}
            busy={loading || searching || generating}
            fileAsk={fileAsk}
            changeOk={changeOk}
            changeAsk={changeAsk}
            changeJob={changeJob}
            live={live?.first === messages[0]?.id ? live : null}
            wakingBackend={wakingBackend}
            errorMsg={errorMsg}
            importError={eincmImportError}
            onPresetTask={handlePresetTask}
            boxId={effectiveBoxId}
            onExpandPreview={setExpandedPreview}
            onImageSettled={handleImageSettled}
            onDownload={handleDownloadGenerated}
            onRegenerate={handleRegenerate}
            editing={editing}
            onEditStart={(id) => setEditing({ id, text: messages.find((m) => m.id === id)?.content || "" })}
            onEditCancel={() => setEditing(null)}
            onEditSend={handleEditSend}
            onVersion={(owner, at) => setVersionPicks((prev) => ({ ...prev, [owner]: at }))}
            onShowInGraph={showAnswerInGraph}
            savedIdOf={isIncognito ? null : savedIdOf}
            starters={ownPages && !isMobile ? starters.filter((s) => s.example) : starters}
            starterHint={starterHint}
            canvasJob={canvasJob}
            canvasJobHere={!canvasJob || canvasJob.chat === canvasChat}
          />
          </CanvasCards.Provider>
          </OpenInCanvas.Provider>
          </RecordColumn.Provider>
          </ShowShared.Provider>
          </ReceiptLines.Provider>

          <ChatInput
            input={input}
            onInputChange={setInput}
            onKeyDown={handleKeyDown}
            onSend={handleSend}
            onGenerate={handleGenerateDocument}
            onToggleSearch={() => setSearchMode(!searchMode)}
            isIncognito={isIncognito}
            imageOpen={imageOpen}
            onToggleImage={() => setImageOpen((o) => !o)}
            onImageStarted={handleImageStarted}
            imageBusy={!!imageBusyId}
            imageChat={isIncognito ? null : conversationId}
            searchMode={searchMode}
            loading={loading}
            generating={generating}
            searching={searching}
            uploading={uploading}
            onUploadFiles={handleUploadFiles}
            models={models}
            frontierInfo={frontierInfo}
            selectedModel={selectedModel}
            onSelectModel={handleSelectModel}
            selectedThinking={selectedThinking}
            onSelectThinking={setSelectedThinking}
            showThinking={showThinking}
            onShowThinking={(on) => { setShowThinking(on); saveShow(on); }}
            canStop={stoppable || !!streamingMsgId}
            onStop={handleStop}
            activeDoc={activeDoc}
            onClearDoc={clearActiveDoc}
            pictures={isIncognito ? [] : pictures}
            pictureBusy={pictureBusy}
            preparing={preparing}
            onRemovePicture={handleRemovePicture}
            video={isIncognito ? null : video}
            onRemoveVideo={handleRemoveVideo}
            modelSees={modelSees}
            visionModel={visionModel}
            onUseVisionModel={() => visionModel && handleSelectModel(visionModel.id)}
            canvasTarget={canvasTarget}
            canvasUse={canvasUse}
            onDropCanvasTarget={dropCanvasTarget}
            number={acent ? messages.filter((m) => m.role === "user").length + 1 : undefined}
            onToggleNewCanvas={toggleNewCanvas}
          />
        </div>

        {showRecord && (
          <aside key="answer" className="nx-side" aria-label="Answer record">
            <h2>Answer record</h2>
            {!recordId && <p>After an answer you see here which model wrote it, what it used, and its links.</p>}
            {recordPick && recordId !== lastAnswer && <button type="button" className="btn-bare nx-show" onClick={() => setRecordPick(null)}>Back to the newest answer</button>}
            <div className="nx-side-body" ref={setRecordHost} />
          </aside>
        )}
        {showSide && page === "workforces" && <aside key="access" className="nx-side" ref={setAccessHost} aria-label="Access record" />}

        {canvasId && (
          <CanvasPanel
            key={canvasId}
            ref={canvasPanelRef}
            canvasId={canvasId}
            boxId={effectiveBoxId}
            onClose={() => setCanvasOpen(null)}
            onChanged={handleCanvasChanged}
            onDeleted={handleCanvasDeleted}
            job={canvasJob?.id === canvasId ? canvasJob : null}
            aiBusy={loading || searching || generating}
            onAsk={(text, extra) => askCanvasAi(text, { id: canvasId, ...extra })}
            onStop={handleStop}
            changes={canvasChanges?.id === canvasId ? canvasChanges : null}
            aiNote={canvasNote?.id === canvasId ? canvasNote : null}
            onAiNoteRead={() => setCanvasNote(null)}
            suggestion={suggestions[canvasId] || null}
            onSuggestionDone={(applied) => handleSuggestionDone(canvasId, applied)}
          />
        )}

      </div>

      {commandOpen && neo && <NeoCommand chats={neoChats.list} go={goCommand} onClose={() => setCommandOpen(false)} />}

      {isMobile && kashir && <KashirTabs {...kashirNav} />}

      {sharedOpen && <SharedInChat chatId={sharedOpen} onClose={() => setSharedOpen(null)} />}

      {expandedPreview && (
        <PreviewModal
          preview={expandedPreview}
          onClose={() => setExpandedPreview(null)}
          onDownload={handleDownloadGenerated}
        />
      )}

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        initialSection={settingsSection}
        onSection={setSettingsSection}
      />

      <HistorySidebar
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        activeConversationId={conversationId}
        onSelectConversation={loadConversation}
        onNewChat={startNewChat}
        onStartIncognito={startIncognitoChat}
        incognitoSessions={incognitoSessions}
        vaultStatus={vault.status}
        onVaultSetup={() => vault.openDialog("setup")}
        onVaultUnlock={() => vault.openDialog("unlock")}
        onVaultLock={handleVaultLock}
        onVaultErase={() => vault.openDialog("erase")}
        tools={historyTools}
        onOpenSettings={(section) => { setHistoryOpen(false); openSettings(section); }}
        onOpenBoxes={() => { setHistoryOpen(false); openWorkforce(null); }}
        importFileRef={importFileRef}
        onImportFile={handleImportFile}
      />

      {vault.dialogMode && (
        <VaultDialog
          mode={vault.dialogMode}
          onSetup={vault.setup}
          onUnlock={vault.unlock}
          onErase={handleVaultErase}
          onClose={vault.closeDialog}
        />
      )}

      {eincmDialogOpen && (
        <EincmDialog
          onSave={handleIncognitoCompressedSave}
          onDelete={handleIncognitoStandardDelete}
          onCancel={() => setEincmDialogOpen(false)}
        />
      )}

      {/* UP-1a: the styled confirm dialog used by delete chat / remove file / delete workforce */}
      <ConfirmHost />
    </div>
  );
}