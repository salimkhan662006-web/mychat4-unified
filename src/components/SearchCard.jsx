// Web-search answer card: the AI's cited answer plus a clickable list of sources.

import { Search, TriangleAlert } from "lucide-react";
import Icon from "./Icon";
import AnswerCheck from "./AnswerCheck";
import WroteIt from "./WroteIt";
import AnswerRecord from "./AnswerRecord";
import { ReceiptPanel, ReceiptPill, ReceiptRow, ReceiptTile } from "./Receipt";
import { AcentFacts } from "./AcentParts";
import { useLook } from "../useLook";
import { useRecord } from "../recordContext";
import { useAnswerCheck } from "../useAnswerCheck";
import { useReceipt } from "../useReceipt";
import { dayText, warningText } from "../searchWarning";
import { press } from "../press";

// Extracts a display hostname from a URL without ever throwing —
// search results come from the open web, so a malformed URL shouldn't
// be able to crash the whole chat view.
function safeHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * Splits a search answer on [n] citation markers and renders each one
 * as a small clickable chip that scrolls to and briefly highlights the
 * matching source card below. messageId scopes the source element ids
 * so citations in different search answers never collide.
 */
function renderAnswerWithCitations(text, messageId) {
  const parts = text.split(/(\[\d+\])/g);

  function handleCitationClick(num) {
    const el = document.getElementById(`${messageId}-source-${num}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("search-source-flash");
    setTimeout(() => el.classList.remove("search-source-flash"), 1200);
  }

  return parts.map((part, i) => {
    const match = part.match(/^\[(\d+)\]$/);
    if (match) {
      const num = match[1];
      return (
        <span
          key={i}
          className="citation-chip"
          {...press(() => handleCitationClick(num))}
        >
          {num}
        </span>
      );
    }
    return part.split("\n").map((line, j, arr) => (
      <span key={`${i}-${j}`}>
        {line}
        {j < arr.length - 1 && <br />}
      </span>
    ));
  });
}

export default function SearchCard({ message, models }) {
  const m = message;
  const warning = warningText(m.warning);
  const record = useRecord(m.id); // NeoXA: the column beside the chat
  const acent = useLook() === "acentxe";
  // m.saving gives the id of an answer that has just arrived, or null when saving failed.
  const checking = useAnswerCheck(m.check, async () => m.savedId || (await m.saving));
  const receipt = useReceipt(m.receipt); // Exodus step 5: Tavily got the question, then an AI got it with the pages
  const panel = receipt && <ReceiptPanel r={receipt} check={checking.receipt} />;
  const card = (
      <div className="search-card">
        {acent ? <div className="ax-head"><h3>Answer</h3></div> : <div className="search-card-label"><Icon icon={Search} size={13} className="ico-inline" />Web search</div>}
        {warning && (
          <div className={`search-warning ${warning.strong ? "strong" : ""}`} role="note">
            <Icon icon={TriangleAlert} size={15} className="search-warning-icon" />
            <div>
              <div className="search-warning-title">{warning.title}</div>
              <div className="search-warning-text">
                {warning.text}
                {m.warning.note && <> The AI&apos;s note: &ldquo;{m.warning.note}&rdquo;</>}
              </div>
            </div>
          </div>
        )}
        <div className="search-card-answer">
          {renderAnswerWithCitations(m.content, m.id)}
        </div>
        <AnswerCheck message={m} state={checking} />
        {!receipt && <ReceiptRow receipt={checking.receipt} />}
        {m.sources?.length > 0 && (
          <div className="search-sources">
            <div className="search-sources-label">Sources</div>
            {m.sources.map((s, i) => (
              <a
                key={i}
                id={`${m.id}-source-${i + 1}`}
                className="search-source-item"
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="search-source-num">{i + 1}</span>
                <div className="search-source-text">
                  <div className="search-source-title">{s.title}</div>
                  <div className="search-source-url">
                    {safeHostname(s.url)} · {dayText(s.date) || "no date"}
                    {m.warning?.older?.includes(i + 1) && (
                      <span className="search-source-tag">{m.warning.kind === "conflict" ? "Older, contradicted" : "Contradicted"}</span>
                    )}
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
        {!record.inColumn && !acent && (
          <WroteIt provider={m.provider} models={models} did="answered from these web results.">
            {receipt && <> <button type="button" className="btn-bare rcp-word" title="Which AI got what" {...receipt.press}>Receipt</button></>}
          </WroteIt>
        )}
        {!record.inColumn && !acent && panel}
        <AnswerRecord
          record={record}
          provider={m.provider}
          models={models}
          rows={[["Source", "Web pages", "good"], ["Web search", "Used"], ["Pages", m.sources?.length], ["Warning", warning?.title, "warn"]]}
        >
          {receipt && <div className="answer-trace"><div className="trace-row"><ReceiptPill r={receipt} /></div>{panel}</div>}
        </AnswerRecord>
      </div>
  );
  return (
    <div className="msg-row ai">
      <div className="msg-avatar"></div>
      {acent ? (
        <div className="ai-response-stack">
          {card}
          <AcentFacts sources={["Memory", "Web"]} used="Web" note={`Written from ${m.sources?.length || 0} web page${m.sources?.length === 1 ? "" : "s"}.`} provider={m.provider} models={models}>
            {receipt && <ReceiptTile r={receipt}>{panel}</ReceiptTile>}
          </AcentFacts>
        </div>
      ) : card}
    </div>
  );
}