// A normal chat message (user or assistant), including the typing-stream
// effect and any tree/chart the AI attached.
// UP-1a: AI replies are drawn as markdown (bold, lists, tables, code blocks with Copy).
// Your own messages stay plain text, exactly as you typed them.
import StructuredResponse from "./StructuredResponse";
import Markdown from "./Markdown";

export default function MessageBubble({ message, isStreaming, displayed }) {
  const m = message;
  const shownText = isStreaming ? displayed : m.content;
  const cursor = isStreaming ? <span className="stream-cursor"></span> : null;

  return (
    <div className={`msg-row ${m.role === "user" ? "user" : "ai"}`}>
      {m.role === "assistant" && <div className="msg-avatar"></div>}
      <div className="ai-response-stack">
        <div className="msg-bubble">
          {m.role === "assistant" ? (
            <Markdown text={shownText} streaming={isStreaming} tail={cursor} />
          ) : (
            <>
              {shownText.split("\n").map((line, j, arr) => (
                <span key={j}>
                  {line}
                  {j < arr.length - 1 && <br />}
                </span>
              ))}
              {cursor}
            </>
          )}
          {m.provider && !isStreaming && (
            <div className="provider-tag">
              {m.provider}
              {m.regenerated && <span className="msg-regen-tag"> · regenerated</span>}
            </div>
          )}
        </div>
        {!isStreaming && m.structure && (
          <StructuredResponse structure={m.structure} />
        )}
      </div>
    </div>
  );
}
