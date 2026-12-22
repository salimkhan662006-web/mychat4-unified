import { useState, useRef, useCallback } from "react";

/**
 * Reveals a full string progressively, word by word, with a small
 * randomized delay so it feels like natural typing rather than a
 * mechanical typewriter. Returns the current visible slice, whether
 * streaming is in progress, a function to start streaming a new
 * full text, and (UP-1a) `finish`, which shows the rest at once —
 * used by the Stop button while a reply is still typing out.
 */
export function useStreamingText() {
  const [displayed, setDisplayed] = useState("");
  const [streaming, setStreaming] = useState(false);
  const timeoutRef = useRef(null);
  const fullRef = useRef("");
  const doneRef = useRef(null);

  const stream = useCallback((fullText, onDone) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    fullRef.current = fullText;
    doneRef.current = onDone || null;
    setDisplayed("");
    setStreaming(true);

    const words = fullText.split(" ");
    let i = 0;

    function next() {
      if (i < words.length) {
        i++;
        // Built from the start each time: adding words[i] inside an updater could lose the first word,
        // because React may run the updater after i has moved on.
        const shown = words.slice(0, i).join(" ");
        setDisplayed(shown);
        const delay = 25 + Math.random() * 45;
        timeoutRef.current = setTimeout(next, delay);
      } else {
        timeoutRef.current = null;
        setStreaming(false);
        const done = doneRef.current;
        doneRef.current = null;
        if (done) done();
      }
    }

    next();
  }, []);

  const finish = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    setDisplayed(fullRef.current);
    setStreaming(false);
    const done = doneRef.current;
    doneRef.current = null;
    if (done) done();
  }, []);

  return { displayed, streaming, stream, finish };
}
