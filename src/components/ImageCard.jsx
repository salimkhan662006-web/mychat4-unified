// Chat card for one image (SU-3). It owns the whole life of the picture:
// it asks the server how the job is going every few seconds, fetches the finished picture with your login,
// and shows it from a blob in this browser's memory. Nothing is saved: leave the chat and it is gone,
// so the card says to download what you want to keep.
// message.job = { jobId, tier, ratio, model, width, height, cost_usd, prompt, receipt } (receipt: of building the prompt)
import { useEffect, useMemo, useRef, useState } from "react";
import { Image as ImageIcon, Download } from "lucide-react";
import { getImageProgress, fetchImageBlob } from "../api";
import Icon from "./Icon";
import { joinReceipts } from "../receipts";
import { ReceiptRow } from "./Receipt";
import { usd } from "./imageKinds";

const POLL_MS = 2500;
const SLOW_AFTER_SECONDS = 90;
const MAX_MISSES = 5;

export default function ImageCard({ message, onSettled }) {
  const job = message.job;
  const [prog, setProg] = useState(null);
  const [src, setSrc] = useState("");
  const [ext, setExt] = useState("jpg");
  const [state, setState] = useState("working"); // working | done | failed | timeout | lost
  const [note, setNote] = useState("");
  const settledRef = useRef(false);
  const settleRef = useRef(onSettled);
  settleRef.current = onSettled;

  useEffect(() => {
    let stop = false;
    let timer = null;
    let url = "";
    let misses = 0;

    function settle() {
      if (!settledRef.current) {
        settledRef.current = true;
        if (settleRef.current) settleRef.current(message.id);
      }
    }

    async function tick() {
      try {
        const p = await getImageProgress(job.jobId);
        if (stop) return;
        misses = 0;
        setProg(p);
        if (p.status === "done") {
          const blob = await fetchImageBlob(job.jobId);
          if (stop) return;
          url = URL.createObjectURL(blob);
          setExt(/png/i.test(blob.type) ? "png" : /webp/i.test(blob.type) ? "webp" : "jpg");
          setSrc(url);
          setState("done");
          settle();
          return;
        }
        if (p.status === "failed" || p.status === "timeout") {
          setState(p.status);
          setNote(p.message || "");
          settle();
          return;
        }
      } catch (err) {
        if (stop) return;
        misses += 1;
        if (/not found|expired/i.test(err.message)) {
          setState("lost");
          setNote("This image has expired. Pictures are only held for 10 minutes.");
          settle();
          return;
        }
        if (misses >= MAX_MISSES) {
          setState("lost");
          setNote("Lost contact with the server. If the image finishes, it will have been counted, but it can't be shown here.");
          settle();
          return;
        }
      }
      timer = setTimeout(tick, POLL_MS);
    }

    tick();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [job.jobId]);

  const receipt = useMemo(() => joinReceipts(job.receipt, prog?.receipt), [job.receipt, prog?.receipt]);
  const elapsed = prog?.elapsed_seconds ?? 0;
  const ratioStyle = { aspectRatio: `${job.width} / ${job.height}` };

  return (
    <div className="msg-row ai">
      <div className="msg-avatar"></div>
      <div className="img-card">
        <div className="img-card-head">
          <span className="img-card-icon"><Icon icon={ImageIcon} size={16} /></span>
          <div>
            <div className="img-card-title">Image · tier {job.tier} · {job.width}×{job.height}</div>
            <div className="img-card-meta">
              {job.model === "klein" ? "Klein" : "Flex"} · ≈ {usd(job.cost_usd)}
              {prog?.output_mp ? ` · billed ${prog.output_mp} MP` : ""}
            </div>
          </div>
        </div>

        {state === "working" && (
          <div className="img-card-wait" style={ratioStyle} role="status">
            <div className="type-dot"></div>
            <div>{prog?.status === "generating" ? "Generating…" : "Queued…"} {elapsed > 0 ? `${elapsed}s` : ""}</div>
            {elapsed >= SLOW_AFTER_SECONDS && (
              <div className="img-card-slow">Still working. You can keep chatting; it will appear here.</div>
            )}
          </div>
        )}

        {state === "done" && src && (
          <>
            <img className="img-card-img" src={src} width={job.width} height={job.height} alt={`Generated image: ${String(job.prompt || "").slice(0, 120)}`} />
            <div className="img-card-actions">
              <a className="img-dl" href={src} download={`isahiri-image-${job.tier}-${job.width}x${job.height}.${ext}`}>
                <Icon icon={Download} size={14} className="ico-inline" />Download
              </a>
              <span className="img-card-meta">Held for 10 minutes. Download it to keep it.</span>
            </div>
          </>
        )}

        {(state === "failed" || state === "timeout" || state === "lost") && (
          <div className="error-box" role="alert">{note || "The image could not be made."}</div>
        )}

        {job.prompt && (
          <details className="img-card-prompt">
            <summary>Prompt used</summary>
            <div>{job.prompt}</div>
          </details>
        )}
        {state !== "working" && prog?.receipt && <ReceiptRow receipt={receipt} />}
      </div>
    </div>
  );
}
