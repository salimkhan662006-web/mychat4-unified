// A normal chat message (user or assistant), including the typing-stream
// effect and any tree/chart the AI attached.
// UP-1b: line, pie, table and flow specs are drawn by VisualCard instead, shown when you pick "B" under the answer.
// UP-1a: AI replies are drawn as markdown (bold, lists, tables, code blocks with Copy).
// Your own messages stay plain text, exactly as you typed them.
// UP-2b: a message you sent with pictures shows their previews for this visit only (they live in this browser's
// memory). Reopened later, it shows "Picture (not stored)", because pictures are never saved.
// UP-3: a message you sent with a video shows its stills as a strip for this visit only; reopened, "Video (not stored)".
// The links of an answer are listed in a box under it, with "Check links" (LinkBox.jsx).
// IM-5a: a workforce answer shows citation numbers in the text and the "Used N parts" row under it.
import { useMemo, useState } from "react";
import { Image as ImageIcon, Film } from "lucide-react";
import StructuredResponse from "./StructuredResponse";
import VisualCard from "./VisualCard";
import ViewPills from "./ViewPills";
import { isNewVisual } from "../visualLayout";
import Markdown from "./Markdown";
import Icon from "./Icon";
import AnswerTrace from "./AnswerTrace";
import CanvasCard from "./CanvasCard";
import SentCard from "./SentCard";
import LinkBox from "./LinkBox";
import Thinking from "./Thinking";
import WroteIt from "./WroteIt";
import MessageTools from "./MessageTools";
import AnswerRecord from "./AnswerRecord";
import { ReceiptPanel, ReceiptPill } from "./Receipt";
import { AcentFacts } from "./AcentParts";
import { useLook } from "../useLook";
import { useRecord } from "../recordContext";
import { useReceipt } from "../useReceipt";
import { citeMap } from "../answerTrace";
import { linksIn } from "../inlineText";

function VideoStills({ message }) {
  const stills = Array.isArray(message.videoStills) ? message.videoStills : [];
  if (stills.length) {
    const t = Math.max(Math.round(message.videoSeconds || 0), 0);
    return (
      <div className="msg-video" title="Only these stills were sent. The video never left your device.">
        <div className="msg-video-strip">
          {stills.map((p, i) => (
            <img key={i} className="msg-video-still" src={p.url} alt={`Still ${i + 1} of the video you attached`} />
          ))}
        </div>
        <div className="msg-video-label">
          <Icon icon={Film} size={12} className="ico-inline" />
          Video · {Math.floor(t / 60)}:{String(t % 60).padStart(2, "0")} · {stills.length} stills · no sound
        </div>
      </div>
    );
  }
  if (!message.videoNotStored) return null;
  return (
    <div className="msg-pictures-gone" title="Only stills of the video were sent to the AI, and they are never stored">
      <Icon icon={Film} size={13} className="ico-inline" />
      Video (not stored)
    </div>
  );
}

function Pictures({ message }) {
  const shown = Array.isArray(message.pictures) ? message.pictures : [];
  if (shown.length) {
    return (
      <div className="msg-pictures">
        {shown.map((p, i) => (
          <img key={i} className="msg-picture" src={p.url} alt={`Picture ${i + 1} you attached`} />
        ))}
      </div>
    );
  }
  const n = message.picturesNotStored || 0;
  if (!n) return null;
  return (
    <div className="msg-pictures-gone" title="Pictures are sent to the AI and never stored">
      <Icon icon={ImageIcon} size={13} className="ico-inline" />
      {n === 1 ? "Picture (not stored)" : `${n} pictures (not stored)`}
    </div>
  );
}

const NOT_CHECKED = new Map();

export default function MessageBubble({ message, thoughts, isStreaming, displayed, onShowInGraph, savedIdOf, givenLinks, hasFiles, sent, models, onEdit, onVersion, quietEdit }) {
  const m = message;
  const shownText = isStreaming ? displayed : m.content;
  const cursor = isStreaming ? <span className="stream-cursor"></span> : null;
  const [view, setView] = useState("A"); // UP-1b: A = the answer only, B = the answer plus the suggested visual
  const cites = useMemo(() => (m.trace ? citeMap(m.trace) : null), [m.trace]);

  const links = useMemo(() => (m.role === "assistant" && !m.isGreeting && !isStreaming ? linksIn(m.content) : []), [m.role, m.isGreeting, m.content, isStreaming]);
  const [linkResults, setLinkResults] = useState(NOT_CHECKED);

  // KashirAX sets a short question as a heading; a long one stays normal text.
  const record = useRecord(m.id); // NeoXA: the column beside the chat
  const long = m.role === "user" && (m.content.length > 110 || m.content.includes("\n"));

  const acent = useLook() === "acentxe"; // tiles under the answer
  // What the answer was written from. `sent` = "picture" or "video", when the question came with one.
  // null = the chat has files or a workforce, but nothing says that this answer used them: then no source is marked.
  const used = m.canvas ? "Canvas" : m.trace ? "Workforce" : sent ? (sent === "video" ? "Video" : "Picture") : m.fromDoc ? "Files" : hasFiles ? null : "Memory";
  const NOTES = {
    Canvas: "Written from the text of this canvas.",
    Workforce: "Written with parts of your workforce. The web was not searched.",
    Video: "The AI saw stills of your video. The web was not searched.",
    Picture: "The AI saw your picture. The web was not searched.",
    Files: "Written from your document. The web was not searched.",
    Memory: "Nothing was looked up. Check facts before you rely on them.",
  };

  // Above the answer; NeoXA has it in the column beside the chat, AcentXE as a tile.
  const thinking = thoughts && <Thinking thoughts={thoughts} provider={m.provider} models={models} tile={acent} />;

  // Exodus step 5: which AI got what. A workforce answer has it in its own row (AnswerTrace), a note of the app under it.
  const receipt = useReceipt(m.receipt);
  const plain = receipt && !m.trace && !m.isGreeting;
  const receiptRow = receipt && <div className="answer-trace"><div className="trace-row"><ReceiptPill r={receipt} /></div><ReceiptPanel r={receipt} /></div>;

  const linkBox = <LinkBox links={links} given={givenLinks} hasFiles={hasFiles || Boolean(m.trace)} results={linkResults} onResults={setLinkResults} />;

  // The A / B choice and the drawing. AcentXE shows them right under the answer, before its tiles.
  const visual = !isStreaming && m.structure && (
    <>
      <ViewPills spec={m.structure} view={view} onChange={setView} />
      {view === "B" && (isNewVisual(m.structure) ? <VisualCard spec={m.structure} /> : <StructuredResponse structure={m.structure} />)}
    </>
  );

  return (
    <div id={`msg-${m.id}`} className={`msg-row ${m.role === "user" ? "user" : "ai"} ${long ? "long" : ""}`}>
      {m.role === "assistant" && <div className="msg-avatar"></div>}
      <div className="ai-response-stack">
        <div className="msg-bubble">
          {acent && m.role === "assistant" && !m.isGreeting && <div className="ax-head"><h3>Answer</h3></div>}
          {!acent && !record.inColumn && thinking}
          {m.role === "assistant" ? (
            <Markdown text={shownText} streaming={isStreaming} tail={cursor} cites={cites} linkResults={linkResults} />
          ) : (
            <>
              <Pictures message={m} />
              <VideoStills message={m} />
              {shownText.split("\n").map((line, j, arr) => (
                <span key={j}>
                  {line}
                  {j < arr.length - 1 && <br />}
                </span>
              ))}
              {cursor}
            </>
          )}
          {m.canvas && !isStreaming && <CanvasCard card={m.canvas} />}
          {m.sent && !isStreaming && <SentCard sent={m.sent} />}
          {!isStreaming && !record.inColumn && !acent && (
            <WroteIt
              provider={m.provider}
              models={models}
              did={m.canvas ? "worked on this canvas." : `answered${m.trace ? " with parts of your workforce" : ""}. The web was not searched.`}
              regenerated={m.regenerated && !m.versions}
            >
              {plain && <> <button type="button" className="btn-bare rcp-word" title="Which AI got what" {...receipt.press}>Receipt</button></>}
            </WroteIt>
          )}
          {!isStreaming && plain && !record.inColumn && !acent && <ReceiptPanel r={receipt} />}
        </div>
        {!isStreaming && <MessageTools message={m} quiet={quietEdit} onEdit={onEdit} onVersion={onVersion} />}
        {/* UP-1b: when the AI attached a visual, you choose: A (the answer) or B (the answer plus the visual).
            Line, pie, table and flow are app-drawn cards; the old tree and bar chart are unchanged.
            The pills only appear after the typing ends, and the JSON never reaches the screen (the server cuts it off). */}
        {!isStreaming && m.role === "assistant" && m.trace && <AnswerTrace message={m} onShowInGraph={onShowInGraph} savedIdOf={savedIdOf} />}
        {m.isGreeting && receiptRow}
        {links.length > 0 && !record.inColumn && !acent && linkBox}
        {acent && visual}
        {acent && !isStreaming && m.role === "assistant" && (
          <AcentFacts
            sources={["Memory", !used || used === "Memory" ? "Files" : used, "Web"]}
            used={used}
            note={used ? NOTES[used] : "From memory, or from your files or workforce. The web was not searched."}
            provider={m.provider}
            models={models}
            regenerated={m.regenerated}
          >
            {thinking}
            {plain && (
              <section className="ax-tile th-tile">
                <div className="ax-head">
                  <h3>Data receipt</h3>
                  <button type="button" className="btn-bare ax-act" aria-label={receipt.open ? "Hide the data receipt" : "Show the data receipt"} {...receipt.press}>{receipt.open ? "Hide" : "Show"}</button>
                </div>
                {receipt.open ? <ReceiptPanel r={receipt} /> : <p>{receipt.summary === "Receipt" ? "Which AI got what." : `${receipt.summary}.`}</p>}
              </section>
            )}
            {links.length > 0 && linkBox}
          </AcentFacts>
        )}
        {!isStreaming && m.role === "assistant" && (
          <AnswerRecord
            record={record}
            provider={m.provider}
            models={models}
            rows={m.canvas ? [["Worked on", "The canvas"]] : m.provider ? [
              ["Source", m.trace ? "Your workforce" : sent ? `Your ${sent}` : m.fromDoc ? "Your document" : hasFiles ? "Memory or your files" : "Memory", m.trace || sent || m.fromDoc ? "good" : "warn"],
              ["Web search", "Not used"],
              ["Asked again", m.regenerated ? "Yes" : null],
            ] : []}
          >
            {thinking}
            {plain && receiptRow}
            {links.length > 0 && linkBox}
          </AnswerRecord>
        )}
        {!acent && visual}
      </div>
    </div>
  );
}
