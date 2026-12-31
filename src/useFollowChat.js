// Keeps the newest message in view while an answer types out, but only until the reader scrolls up.
// From then on the page stays where the reader left it. It follows again when the reader is back at
// the end, sends something, or opens another chat.
import { useCallback, useEffect, useRef } from "react";

const OWN = new Set(["doc-card", "image-card"]); // cards the reader's own press adds
const isOwn = (m) => m?.role === "user" || OWN.has(m?.type);

// `toQuestion`: AcentXE has tiles under every answer, so its view goes to the newest question, not to the end.
// `ref` is the scrolling element. Returns its onScroll.
export function useFollowChat(ref, { messages, scrollKey, displayed, busy, streamingMsgId, toQuestion }) {
  const following = useRef(true);
  const lastTop = useRef(0);
  const lastHeight = useRef(0);
  const before = useRef(null);

  // Only the reader ever moves the page up, so a smaller scrollTop means "stay here". When the text got
  // shorter the browser moves the page up too, so then nothing is decided.
  const look = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.scrollTop;
    const left = el.scrollHeight - el.clientHeight - top;
    if (top < lastTop.current) following.current = left < 2 || (following.current && el.scrollHeight < lastHeight.current);
    else if (top > lastTop.current && left < 24) following.current = true;
    lastTop.current = top;
    lastHeight.current = el.scrollHeight;
  }, [ref]);

  const first = messages[0]?.id;
  const last = messages.at(-1);
  const lastId = last?.id;
  const lastIsOwn = isOwn(last);
  const newest = messages.findLast((m) => m.role === "user")?.id;

  const go = useCallback((behavior) => {
    const el = ref.current;
    if (!el || !following.current) return;
    const question = toQuestion && newest && document.getElementById(`msg-${newest}`);
    if (!question) el.scrollTo({ top: el.scrollHeight, behavior });
    else if (question.getBoundingClientRect().top > el.getBoundingClientRect().top + 4) question.scrollIntoView({ behavior, block: "start" });
    look();
  }, [ref, look, toQuestion, newest]);

  useEffect(() => {
    const was = before.current;
    const now = { first, lastId, busy, news: [scrollKey, displayed, busy, streamingMsgId] };
    before.current = now;
    look();
    if (was) {
      // Nothing new, only another version of a message picked with the arrows: the reader is looking at it.
      if (now.news.every((v, i) => v === was.news[i])) return;
      if (was.first !== first || (was.lastId !== lastId && lastIsOwn) || (busy && !was.busy)) following.current = true;
    }

    // While the answer types out this runs many times a second; a smooth scroll each time would fight the reader.
    go(streamingMsgId ? "instant" : "smooth");
  }, [ref, look, go, scrollKey, displayed, busy, streamingMsgId, toQuestion, newest, first, lastId, lastIsOwn]); // when an answer is complete its card appears under it

  // The first formula of a visit is drawn a moment after its text and is taller than it. While a chat opens, that
  // can look like the reader scrolling up, so whether to follow is decided just before.
  useEffect(() => {
    let follow = null;
    const before = () => { look(); follow = following.current; };
    const after = () => {
      if (follow !== null) following.current = follow;
      follow = null;
      go(streamingMsgId ? "instant" : "smooth"); // smooth: an instant jump is undone by a smooth scroll still under way
    };
    document.addEventListener("formulas-drawing", before);
    document.addEventListener("formulas-drawn", after);
    return () => {
      document.removeEventListener("formulas-drawing", before);
      document.removeEventListener("formulas-drawn", after);
    };
  }, [look, go, streamingMsgId]);

  return look;
}
