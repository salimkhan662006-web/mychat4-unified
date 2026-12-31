// The place of an answer that is still being made. No bubble: that comes with the answer. What it says comes from the
// server at the moment it happens (live_chat.py), and the thinking is the model's own text, as plain text.
import { useEffect, useRef, useState } from "react";
import { aiName } from "../aiNames";

export const Dots = () => <span className="live-dots" aria-hidden="true"><i /><i /><i /></span>;

// live = { ai, phase: "ask" | "think" | "write", text, why, since, before } (App.jsx)
export default function LiveReply({ live }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // The newest line stays in view until the reader scrolls up in it.
  const box = useRef(null);
  const following = useRef(true);
  useEffect(() => {
    if (box.current && following.current) box.current.scrollTop = box.current.scrollHeight;
  }, [live.text]);

  const name = aiName(live.ai);
  const seconds = Math.floor((now - live.since) / 1000);
  const words = live.phase === "write" ? `${name} is writing the answer`
    : live.phase === "think" ? `${name} is thinking`
      : live.before ? `${aiName(live.before)} gave no answer. Asking ${name}` : `Asking ${name}`;
  return (
    <div className="live">
      <p className="live-line">
        <Dots />
        <span><span role="status">{words}…</span>{seconds > 1 && <span aria-hidden="true"> {seconds} s</span>}</span>
      </p>
      {live.why === "maker" && <p className="live-why">Its thinking stays hidden, because its maker advises against showing it.</p>}
      {live.text && (
        <div
          className="live-text"
          ref={box}
          tabIndex={0}
          role="group"
          aria-label="What the AI is thinking"
          onScroll={(e) => { const el = e.currentTarget; following.current = el.scrollHeight - el.clientHeight - el.scrollTop < 24; }}
        >
          <div>{live.text}</div>
        </div>
      )}
    </div>
  );
}
