// Canvas C2 and C5: the frame in which canvas code runs. It holds a page of the preview address
// (canvas-preview/worker.js), never this site, because the login is kept here. The frame has no origin, no network
// and no windows. Everything it sends back is untrusted. Taking the frame away ends the code.
import { useEffect, useRef } from "react";
import { PREVIEW_URL } from "../previewAddress";

const MAX_MESSAGES_A_SECOND = 60; // the preview page itself sends about 10
const MAX_RELOADS = 5; // a page may reload itself ("Play again"), but not in a circle
const ANSWER_TIME = 10000;

// `first` is what the frame gets when it is ready. `sendRef.current(message)` sends more.
// onPhase: running | silent | flood | circle
export default function CanvasFrame({ page = "", first, onMessage, onPhase, sendRef, ...rest }) {
  const ref = useRef(null);

  useEffect(() => {
    const frame = ref.current;
    let port = null;
    let starts = 0;
    let count = 0;
    let since = 0;
    const wait = setTimeout(() => onPhase("silent"), ANSWER_TIME);
    if (sendRef) sendRef.current = (message) => port?.postMessage(message);

    function onPort({ data }) {
      const now = Date.now();
      if (now - since > 1000) {
        since = now;
        count = 0;
      }
      count += 1;
      if (count > MAX_MESSAGES_A_SECOND) return onPhase("flood");
      if (data && typeof data === "object") onMessage(data);
    }

    // The frame says "ready" each time its page starts: once at first, and again when the page reloads itself.
    function onReady(e) {
      if (e.source !== frame.contentWindow || e.data?.type !== "canvas-preview-ready") return;
      clearTimeout(wait);
      starts += 1;
      if (starts > MAX_RELOADS + 1) return onPhase("circle");
      port?.close();
      const channel = new MessageChannel();
      port = channel.port1;
      port.onmessage = onPort;
      // "*" because a frame without an origin can't be named. It can only hold the preview address (frame-src).
      frame.contentWindow.postMessage(first, "*", [channel.port2]);
      onPhase("running");
    }

    window.addEventListener("message", onReady);
    frame.src = PREVIEW_URL + page; // set here, so "ready" can't come before we listen
    return () => {
      window.removeEventListener("message", onReady);
      clearTimeout(wait);
      port?.close();
    };
  }, [page, first, onMessage, onPhase, sendRef]);

  return <iframe ref={ref} title="Preview of the canvas" sandbox="allow-scripts allow-forms" allow="" referrerPolicy="no-referrer" {...rest} />;
}
