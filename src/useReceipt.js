// One data receipt on the screen (components/Receipt.jsx): open or closed, and loaded from the server when it is opened.
// `receipt` = what the message holds: the whole receipt after a new answer, or only its id.
import { useContext, useId, useState } from "react";
import { readReceipt } from "./api";
import { ReceiptLines, receiptSummary } from "./receipts";

const WAIT_MS = 4 * 60 * 1000; // no answer takes longer

export function useReceipt(receipt) {
  const line = useContext(ReceiptLines).get(receipt?.id);
  const [open, setOpen] = useState(false);
  const [got, setGot] = useState(null); // { receipt } or { problem }
  const [loading, setLoading] = useState(false);
  const id = useId();
  if (!receipt) return null;
  const whole = got?.receipt || (receipt.rounds ? receipt : null);

  async function load() {
    setLoading(true);
    try {
      const r = await readReceipt(receipt.id);
      setGot({ receipt: r, still: r.state === "open" && Date.now() - new Date(r.created_at) < WAIT_MS });
    } catch (e) {
      setGot({
        problem: e.status === 404
          ? "There is no receipt for this message. If it was stopped before it reached our server, nothing was sent."
          : String(e.message || e),
      });
    } finally {
      setLoading(false);
    }
  }

  return {
    open,
    summary: receiptSummary(whole || line),
    press: { "aria-expanded": open, "aria-controls": open ? id : undefined, onClick: () => { setOpen(!open); if (!open && !whole && !loading) load(); } },
    id,
    receipt: whole,
    still: got?.still,
    problem: !whole && got?.problem,
    loading: loading || (!whole && !got),
    onAgain: load,
  };
}
