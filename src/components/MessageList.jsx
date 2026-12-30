// The scrolling conversation: picks the right card for each message type,
// shows the typing indicator, and keeps the view scrolled to the newest message.
import { Fragment, useEffect, useMemo, useRef } from "react";
import MessageBubble from "./MessageBubble";
import SearchCard from "./SearchCard";
import DocCard from "./DocCard";
import GenCard from "./GenCard";
import ImageCard from "./ImageCard";
import SuggestChip from "./SuggestChip";
import RepoAsk from "./RepoAsk";
import HeroMark from "./HeroMark";
import MessageActions from "./MessageActions";
import StarterPills from "./StarterPills";
import CanvasProgress from "./CanvasProgress";
import { useLook } from "../useLook";
import { stripMarks } from "../answerTrace";
import { linksIn } from "../inlineText";
import { linkKey } from "../linkMarks";

// The newest real AI reply (not a greeting/status line).
function lastAssistantTextId(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role === "assistant" && m.type === "text" && !m.isGreeting) return m.id;
  }
  return null;
}

// UP-1a: Regenerate is only offered for normal chat replies. Replies to a document
// preset, a web search or a presentation/spreadsheet request come from other tools.
const TOOL_LABELS = new Set(["Summarise", "Key points", "Flag risks", "Action items"]);
function canRegenerate(messages, index) {
  if (messages[index].forCanvas || messages[index].canvas) return false; // Canvas C3: asking again would change the canvas again
  for (let i = index - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.isGreeting) continue;
    if (m.role === "assistant" && m.type === "text") continue; // an earlier answer to the same question (Regenerate)
    if (m.role !== "user" || m.type !== "text") return false;
    const t = String(m.content || "");
    return !TOOL_LABELS.has(t) && !/^(🔍|🎯|📊)/u.test(t);
  }
  return false;
}

// The user message that prompted the reply at `index`.
function userTextBefore(messages, index) {
  for (let i = index - 1; i >= 0; i--) {
    if (messages[i].role === "user" && messages[i].type === "text") return messages[i].content;
  }
  return "";
}

// "picture" or "video" when the question before the reply at `index` came with one.
function sentBefore(messages, index) {
  for (let i = index - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== "user") continue;
    if (m.videoStills?.length || m.videoNotStored) return "video";
    return m.pictures?.length || m.picturesNotStored ? "picture" : null;
  }
  return null;
}

export default function MessageList({
  messages,
  streamingMsgId,
  displayed,
  busy,
  wakingBackend,
  errorMsg,
  importError,
  onPresetTask,
  onExpandPreview,
  onDownload,
  onImageSettled,
  onRegenerate,
  starters,
  starterHint,
  boxId,
  hero,
  models,
  onShowInGraph,
  canvasJob,
  canvasJobHere = true,
}) {
  const bottomRef = useRef(null);

  // AcentXE: tiles follow under every answer, so the view goes to the newest question, not to the end.
  const acent = useLook() === "acentxe";
  const newest = messages.findLast((m) => m.role === "user")?.id;
  useEffect(() => {
    const at = acent && newest && document.getElementById(`msg-${newest}`);
    if (at) {
      if (at.getBoundingClientRect().top > at.parentElement.getBoundingClientRect().top + 4) at.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, displayed, busy, streamingMsgId, acent, newest]); // when an answer is complete its card appears under it

  // For the links box: the links the person typed, and whether an answer may quote a file.
  const givenLinks = useMemo(() => new Set(messages.filter((m) => m.role === "user").flatMap((m) => linksIn(m.content)).map(linkKey)), [messages]);
  // From the first document on: one added later says nothing about the answers before it.
  const firstDoc = messages.findIndex((m) => m.type === "doc-card");

  const lastReplyId = lastAssistantTextId(messages);
  // UP-1a: an empty chat (only the greeting) shows the starter pills.
  const emptyChat = !busy && messages.every((m) => m.isGreeting && !m.isStatus);
  const pills = emptyChat ? <StarterPills starters={starters} hint={starterHint} /> : null;
  const suggestTargetId = boxId ? lastReplyId : null;
  // Phone only: an empty new chat shows the big wordmark instead of a greeting bubble.
  const heroText =
    hero && !busy && messages.length > 0 && messages.every((m) => m.isGreeting && !m.isStatus)
      ? messages[messages.length - 1].content
      : null;

  if (heroText) {
    return (
      <div className="messages">
        <HeroMark text={heroText} />
        {pills}
        {errorMsg && <div className="error-box">{errorMsg}</div>}
        {importError && <div className="error-box">Import failed: {importError}</div>}
      </div>
    );
  }

  return (
    <div className="messages">
      {messages.map((m, index) => {
        if (m.type === "doc-card") {
          return <DocCard key={m.id} message={m} onPresetTask={onPresetTask} />;
        }
        if (m.type === "search-card") {
          return <SearchCard key={m.id} message={m} models={models} />;
        }
        if (m.type === "doc-gen-card") {
          return (
            <GenCard
              key={m.id}
              message={m}
              onExpand={onExpandPreview}
              onDownload={onDownload}
            />
          );
        }

        if (m.type === "image-card") {
          return <ImageCard key={m.id} message={m} onSettled={onImageSettled} />;
        }

        const showSuggest = m.id === suggestTargetId && !m.canvas && streamingMsgId !== m.id && !busy;
        const showActions = m.id === lastReplyId && streamingMsgId !== m.id && !busy;

        return (
          <Fragment key={m.id}>
            <MessageBubble
              message={m}
              isStreaming={streamingMsgId === m.id}
              displayed={displayed}
              onShowInGraph={onShowInGraph}
              givenLinks={givenLinks}
              hasFiles={Boolean(boxId) || (firstDoc >= 0 && firstDoc < index)}
              sent={m.role === "assistant" ? sentBefore(messages, index) : null}
              models={models}
            />
            {showActions && (
              <MessageActions
                key={`ma-${m.id}`}
                text={stripMarks(m.content)}
                onRegenerate={onRegenerate && canRegenerate(messages, index) ? () => onRegenerate(m.id) : null}
              />
            )}
            {showActions && m.askBox && m.askBox === boxId && (
              <RepoAsk
                key={`ra-${m.id}`}
                boxId={boxId}
                question={userTextBefore(messages, index)}
                answer={stripMarks(m.content)}
                onAskAgain={onRegenerate && canRegenerate(messages, index) ? () => onRegenerate(m.id) : null}
              />
            )}
            {showSuggest && (
              <SuggestChip
                key={`sg-${m.id}`}
                boxId={boxId}
                userMessage={userTextBefore(messages, index)}
                reply={stripMarks(m.content)}
              />
            )}
          </Fragment>
        );
      })}

      {pills}

      {busy && (
        <div className="msg-row ai">
          <div className="msg-avatar"></div>
          <div className="msg-bubble typing-bubble">
            {wakingBackend ? (
              <span className="waking-text">Waking up the AI backend, this can take up to a minute on first use…</span>
            ) : canvasJob ? (
              <CanvasProgress job={canvasJob} elsewhere={!canvasJobHere} />
            ) : (
              <>
                <span className="type-dot"></span>
                <span className="type-dot" style={{ animationDelay: "0.2s" }}></span>
                <span className="type-dot" style={{ animationDelay: "0.4s" }}></span>
              </>
            )}
          </div>
        </div>
      )}

      {errorMsg && <div className="error-box">{errorMsg}</div>}
      {importError && <div className="error-box">Import failed: {importError}</div>}

      <div ref={bottomRef} />
    </div>
  );
}