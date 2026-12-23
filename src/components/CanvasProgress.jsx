// Canvas C3: what the AI is doing, with the seconds, so a long wait doesn't look like a stuck app.
import { useEffect, useState } from "react";

export default function CanvasProgress({ job, elsewhere, short }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const seconds = Math.max(Math.floor((now - job.since) / 1000), 0);
  const words = short ? (job.again ? "Trying once more" : "AI at work") : elsewhere ? "The AI is still working on a canvas in another chat" : job.again ? "The first try didn't fit, trying once more" : job.id ? "The AI is working on this canvas" : "The AI is building your canvas";
  const written = !short && job.chars >= 100 ? `, about ${(Math.floor(job.chars / 100) * 100).toLocaleString()} characters written` : "";
  return <span className="cv-progress">{words}…{seconds > 1 ? ` ${seconds} s` : ""}{written}</span>;
}
