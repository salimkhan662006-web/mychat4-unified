// Phone version of the graph: one file at a time and the files it connects to.
// Tap a connected file to hop to it. Link / Unlink work with taps instead of drags.
// AI lines (found by reading the files) carry an AI badge and a "Mine" button that turns them into yours.
// Pattern groups (IM-3b) show as tappable chips: tap one to see its files, tap a file to hop to it.
// A dashed chip border means the group was found by the AI.
// IM-5a: opened from "Show in map" under an answer, it starts on a file that answer used, lists those files
// first and marks the lines it followed.
import { useState, useMemo } from "react";
import { ChevronRight } from "lucide-react";
import { aiLinkType, AI_TYPE_COLORS, AI_TYPE_NAMES } from "./lineKinds";
import { groupColor, patternText } from "./groupKinds";
import ProposalList from "./ProposalList";
import UseProposals from "./UseProposals";
import Icon from "./Icon";
import { press, pressRow } from "../press";

export default function BoxNeighbours({
  files,
  lines,
  groups = [],
  onCreateLine,
  onDeleteLine,
  onPromoteLine,
  onPromoteGroup,
  onDeleteGroup,
  proposals = [],
  groupLimits,
  suggesting,
  busyProposalId,
  onSuggest,
  onApproveProposal,
  onDismissProposal,
  useProposals = [], // IM-5b: learned from the files your answers cite together
  onApproveUse,
  onDismissUse,
  onRescan,
  scanning,
  spotlight = null,
  focusId, // the file on screen; kept by the page, so it survives a look at the Routes tab
  onFocus: setFocusId,
}) {
  const [openGroupId, setOpenGroupId] = useState(null);

  const degree = useMemo(() => {
    const d = {};
    lines.forEach((l) => {
      d[l.a_id] = (d[l.a_id] || 0) + 1;
      d[l.b_id] = (d[l.b_id] || 0) + 1;
    });
    return d;
  }, [lines]);

  // IM-5a: the files an answer used (still in this workforce), in the order it used them.
  const usedFiles = spotlight ? [...spotlight.files.values()].filter((u) => files.some((f) => f.id === u.id)) : [];
  const usedIds = new Set(usedFiles.map((u) => u.id));

  // Start on the file an answer used first, else on the most connected file.
  const focus =
    files.find((f) => f.id === focusId) ||
    files.find((f) => usedFiles.length && f.id === usedFiles[0].id) ||
    [...files].sort((a, b) => (degree[b.id] || 0) - (degree[a.id] || 0))[0];
  if (!focus) return null;

  // Your lines first, then the AI's.
  const linked = lines
    .filter((l) => l.a_id === focus.id || l.b_id === focus.id)
    .map((l) => ({ line: l, other: files.find((f) => f.id === (l.a_id === focus.id ? l.b_id : l.a_id)) }))
    .filter((x) => x.other)
    .sort((x, y) => Number(x.line.kind === "a") - Number(y.line.kind === "a"));
  const linkedIds = new Set(linked.map((x) => x.other.id));
  const others = files.filter((f) => f.id !== focus.id && !linkedIds.has(f.id));
  const aiLinked = linked.filter((x) => x.line.kind === "a").length;

  // Groups: the ones this file belongs to first, then the rest.
  const focusGroups = groups.filter((g) => (g.files || []).some((f) => f.id === focus.id));
  const otherGroups = groups.filter((g) => !focusGroups.includes(g));
  const openGroup = groups.find((g) => g.id === openGroupId) || null;
  const knownIds = new Set(files.map((f) => f.id));

  function chip(g) {
    const ai = g.created_by === "a";
    return (
      <span
        key={g.id}
        className={`bx-gchip ${ai ? "ai" : ""} ${g.kind === "f" ? "f" : ""} ${openGroupId === g.id ? "open" : ""}`}
        style={{ "--gc": groupColor(g.id) }}
        {...press(() => setOpenGroupId(openGroupId === g.id ? null : g.id))}
      >
        <span className="bx-gchip-dot" />
        {g.name}
        <span className="bx-row-meta">{(g.files || []).length}</span>
      </span>
    );
  }

  return (
    <div className="bx-nb">
      {(onRescan || onSuggest) && (
        <div className="bx-scan-row">
          {onRescan && (
            <button className="bx-btn ghost small" disabled={scanning} onClick={onRescan}>
              {scanning ? "Scanning…" : "Re-scan files"}
            </button>
          )}
          {onSuggest && (
            <button
              className="bx-btn ghost small"
              disabled={
                suggesting ||
                files.length < (groupLimits?.min_suggest_files ?? 4) ||
                proposals.length >= (groupLimits?.max_proposals ?? 3)
              }
              onClick={onSuggest}
            >
              {suggesting ? "Thinking…" : "Suggest groups"}
            </button>
          )}
        </div>
      )}

      {proposals.length > 0 && (
        <>
          <div className="bx-section-label">Proposed by AI ({proposals.length})</div>
          <ProposalList
            proposals={proposals}
            files={files}
            limits={groupLimits}
            busyId={busyProposalId}
            onApprove={onApproveProposal}
            onDismiss={onDismissProposal}
          />
        </>
      )}

      {useProposals.length > 0 && (
        <>
          <div className="bx-section-label">Proposed by use ({useProposals.length})</div>
          <UseProposals proposals={useProposals} onApprove={onApproveUse} onDismiss={onDismissUse} />
        </>
      )}

      {usedFiles.length > 0 && (
        <>
          <div className="bx-section-label">Used in this answer</div>
          {usedFiles.map((u) => (
            <div key={u.id} className={`bx-row bx-used`} {...press(() => setFocusId(u.id))}>
              <div className="bx-row-text">
                <div className="bx-row-title">{u.name}</div>
                <div className="bx-row-meta">
                  {u.parts.length === 1 ? `part ${u.parts[0]}` : `parts ${u.parts.join(", ")}`} · {[...u.ways].join(", ")}
                  {u.cited ? " · cited" : ""}
                </div>
              </div>
              {u.id === focus.id && <span className="bx-badge">here</span>}
              <Icon icon={ChevronRight} size={14} />
            </div>
          ))}
        </>
      )}

      <select className="bx-select" value={focus.id} onChange={(e) => setFocusId(e.target.value)}>
        {files.map((f) => (
          <option key={f.id} value={f.id}>{f.filename}</option>
        ))}
      </select>

      <div className="bx-nb-focus">
        <div className="bx-nb-name">
          {focus.filename}
          {usedIds.has(focus.id) && <span className="bx-used-badge">used in the answer</span>}
        </div>
        <div className="bx-row-meta">
          {linked.length} connected file{linked.length === 1 ? "" : "s"}
          {aiLinked > 0 ? ` · ${aiLinked} found by AI` : ""}
        </div>
      </div>

      {focusGroups.length > 0 && (
        <>
          <div className="bx-section-label">In groups</div>
          <div className="bx-gchips">{focusGroups.map(chip)}</div>
        </>
      )}
      {otherGroups.length > 0 && (
        <>
          <div className="bx-section-label">{focusGroups.length > 0 ? "Other groups" : "Groups"}</div>
          <div className="bx-gchips">{otherGroups.map(chip)}</div>
        </>
      )}

      {openGroup && (
        <div className="bx-gpanel" style={{ "--gc": groupColor(openGroup.id) }}>
          <div className="bx-row-title">
            {openGroup.name}{" "}
            {openGroup.created_by === "a" ? (
              <span className="bx-badge ai" style={{ "--ai": groupColor(openGroup.id) }}>AI</span>
            ) : (
              <span className="bx-badge">You</span>
            )}
          </div>
          <div className="bx-row-meta" style={{ marginBottom: 8 }}>
            {patternText(openGroup)} · {(openGroup.files || []).length} file{(openGroup.files || []).length === 1 ? "" : "s"}
          </div>
          {(openGroup.files || []).filter((f) => knownIds.has(f.id)).map((f) => (
            <div key={f.id} className="bx-row" {...press(() => setFocusId(f.id))}>
              <div className="bx-row-text">
                <div className="bx-row-title">{f.filename}</div>
              </div>
              {f.id === focus.id && <span className="bx-badge">here</span>}
              <Icon icon={ChevronRight} size={14} />
            </div>
          ))}
          <div className="bx-save-row" style={{ marginTop: 8 }}>
            {openGroup.created_by === "a" && onPromoteGroup && (
              <button className="bx-btn primary small" onClick={() => onPromoteGroup(openGroup.id)}>Make it mine</button>
            )}
            {onDeleteGroup && (
              <button
                className="bx-btn danger small"
                onClick={() => {
                  onDeleteGroup(openGroup.id);
                  setOpenGroupId(null);
                }}
              >
                Delete group
              </button>
            )}
            <button className="bx-btn ghost small" onClick={() => setOpenGroupId(null)}>Close</button>
          </div>
        </div>
      )}

      <div className="bx-section-label">Connected to</div>
      {linked.length === 0 && <div className="bx-muted">Nothing yet. Link it to a file below.</div>}
      {linked.map(({ line, other }) => {
        const isAi = line.kind === "a";
        const type = isAi ? aiLinkType(line.label) : null;
        const color = isAi ? AI_TYPE_COLORS[type] : null;
        const followed = !!spotlight && spotlight.lineIds.has(line.id);
        return (
          <div key={line.id} className={`bx-row ${followed ? "bx-used" : ""}`} {...pressRow(() => setFocusId(other.id))}>
            <div className="bx-row-text">
              <div className="bx-row-title">
                {other.filename}
                {followed && <span className="bx-used-badge">followed by the answer</span>}
              </div>
              <div className="bx-row-meta">{isAi ? line.label || AI_TYPE_NAMES[type] : line.label ? line.label : "No label"}</div>
            </div>
            {isAi && <span className="bx-badge ai" style={{ "--ai": color }}>AI</span>}
            {isAi && onPromoteLine && (
              <span
                className="bx-link"
                {...press((e) => {
                  e.stopPropagation();
                  onPromoteLine(line.id);
                })}
              >
                Mine
              </span>
            )}
            <span
              className="bx-link danger"
              {...press((e) => {
                e.stopPropagation();
                onDeleteLine(line.id);
              })}
            >
              Unlink
            </span>
            <Icon icon={ChevronRight} size={14} />
          </div>
        );
      })}

      {others.length > 0 && <div className="bx-section-label">Not connected</div>}
      {others.map((f) => (
        <div key={f.id} className="bx-row" style={{ cursor: "default" }}>
          <div className="bx-row-text">
            <div className="bx-row-title">{f.filename}</div>
          </div>
          <button className="bx-btn ghost small" onClick={() => onCreateLine(focus.id, f.id)}>Link</button>
        </div>
      ))}
    </div>
  );
}