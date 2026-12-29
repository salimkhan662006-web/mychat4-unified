// Groups the AI proposed (IM-4). Nothing here is real until you press Approve.
// Used by the Lines card, the graph's Proposals panel and the phone map.
// Approve and Dismiss are done by the parent; onApprove(id, updates) must return a promise of true/false.
// onHover(fileIds | null) lets the graph light up the files of a proposal while the pointer is on it.
import { useState } from "react";
import FilePicker from "./FilePicker";
import { groupColor } from "./groupKinds";
import { press } from "../press";

export default function ProposalList({ proposals, files, limits, busyId, onApprove, onDismiss, onHover }) {
  const [openId, setOpenId] = useState(null); // proposal whose file names are shown
  const [editId, setEditId] = useState(null); // proposal being edited before approval
  const [nameDraft, setNameDraft] = useState("");
  const [picked, setPicked] = useState(() => new Set());
  const minFiles = limits?.min_f_group_files ?? 2;
  const maxFiles = limits?.max_files_per_group ?? 20;
  const maxName = limits?.max_name_chars ?? 60;

  function startEdit(p) {
    setEditId(p.id);
    setNameDraft(p.name);
    setPicked(new Set((p.files || []).map((f) => f.id)));
  }

  async function approveEdited(p) {
    const ok = await onApprove(p.id, { name: nameDraft.trim(), file_ids: [...picked] });
    if (ok) setEditId(null);
  }

  return (
    <div className="bx-props">
      {proposals.map((p) => {
        const busy = busyId === p.id;
        const editing = editId === p.id;
        const names = (p.files || []).map((f) => f.filename);
        return (
          <div
            key={p.id}
            className="bx-prop"
            style={{ "--gc": groupColor(p.id) }}
            onMouseEnter={() => onHover && onHover((p.files || []).map((f) => f.id))}
            onMouseLeave={() => onHover && onHover(null)}
          >
            <div className="bx-prop-head" {...press(() => setOpenId(openId === p.id ? null : p.id))}>
              <span className="bx-groups-swatch" style={{ background: groupColor(p.id) }} />
              <div className="bx-row-text">
                <div className="bx-row-title">{p.name}</div>
                <div className="bx-row-meta">
                  {names.length} file{names.length === 1 ? "" : "s"}
                  {p.reason ? ` · ${p.reason}` : ""}
                </div>
              </div>
            </div>

            {openId === p.id && !editing && (
              <div className="bx-group-files">
                {names.map((n) => (
                  <div key={n} className="bx-group-file">{n}</div>
                ))}
              </div>
            )}

            {editing ? (
              <>
                <input
                  className="bx-input"
                  style={{ marginTop: 8 }}
                  value={nameDraft}
                  maxLength={maxName}
                  onChange={(e) => setNameDraft(e.target.value)}
                />
                <FilePicker files={files} selected={picked} onChange={setPicked} max={maxFiles} />
                <div className="bx-row-meta">{picked.size} selected (needs {minFiles} to {maxFiles})</div>
                <div className="bx-prop-actions">
                  <button
                    className="bx-btn primary small"
                    disabled={busy || picked.size < minFiles || picked.size > maxFiles || !nameDraft.trim()}
                    onClick={() => approveEdited(p)}
                  >
                    {busy ? "…" : "Approve these"}
                  </button>
                  <button className="bx-btn ghost small" onClick={() => setEditId(null)}>Cancel</button>
                </div>
              </>
            ) : (
              <div className="bx-prop-actions">
                <button className="bx-btn primary small" disabled={busy} onClick={() => onApprove(p.id, {})}>
                  {busy ? "…" : "Approve"}
                </button>
                <button className="bx-btn ghost small" disabled={busy} onClick={() => startEdit(p)}>Edit</button>
                <button className="bx-btn danger small" disabled={busy} onClick={() => onDismiss(p.id)}>Dismiss</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}