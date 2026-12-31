// Full-page graph view of one workforce. Loads its own files and lines, so it always shows the newest data.
// Desktop: the Pixi graph. Phone: the tap-based neighbours map. Both create, delete and promote lines here
// ("Make it mine" turns an AI line into yours) and can re-scan the files for AI lines.
// IM-5a: opened from "Show in graph", a banner names the files an answer used and the graph lights them up.
// IM-5b: pinned routes: a Routes menu in the desktop graph, a Routes tab on the phone.
import { useLook } from "../useLook";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import BoxGraph from "./BoxGraph";
import BoxNeighbours from "./BoxNeighbours";
import AnswerSpotlight from "./AnswerSpotlight";
import RoutesPanel from "./RoutesPanel";
import Icon from "./Icon";
import { useIsMobile } from "../useIsMobile";
import { USE_LABEL, liveProposals, proposalKey, spotlightWithRoutes, withLines } from "../routeKinds";
import {
  listBoxFiles,
  listBoxLines,
  createBoxLine,
  deleteBoxLine,
  promoteBoxLine,
  rescanBoxLines,
  listBoxGroups,
  deleteBoxGroup,
  promoteBoxGroup,
  renameBoxGroup,
  suggestBoxGroups,
  approveBoxGroup,
  editBoxGroupFiles,
  listBoxRoutes,
  findBoxRoutes,
  pinBoxRoute,
  renameBoxRoute,
  deleteBoxRoute,
  getBoxUse,
  dismissUseProposal,
} from "../api";
import { press } from "../press";
import { ReceiptRow } from "./Receipt";

export default function BoxGraphView({ boxId, title, onBack, onError, spotlight = null, onClearSpotlight, onBackToAnswer, onAskMap }) {
  const look = useLook();
  const isMobile = useIsMobile();
  const [files, setFiles] = useState([]);
  const [lines, setLines] = useState([]);
  const [groups, setGroups] = useState([]);
  const [proposals, setProposals] = useState([]); // groups the AI proposed; nothing is real until approved
  const [groupLimits, setGroupLimits] = useState(null);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestReceipt, setSuggestReceipt] = useState(null); // Exodus step 5: of the last "Suggest groups", not saved
  const [busyProposalId, setBusyProposalId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState({ text: "", info: false });
  const [scanning, setScanning] = useState(false);
  const [savedRoutes, setSavedRoutes] = useState([]); // IM-5b: pinned routes as the server sent them
  const [routeLimits, setRouteLimits] = useState(null); // null = routes could not be loaded, so they stay hidden
  const [useFound, setUseFound] = useState([]); // proposals learned from use, as the server sent them
  const [mobileTab, setMobileTab] = useState("map"); // phone: "map" (neighbours) or "routes"
  const [focusId, setFocusId] = useState(null); // phone: the file the map is on
  const [mapQuestion, setMapQuestion] = useState(""); // IM-5a: "Ask about this map"

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // Groups, routes and use are a bonus: if one of those calls fails the graph still works.
    Promise.all([
      listBoxFiles(boxId),
      listBoxLines(boxId),
      listBoxGroups(boxId).catch(() => null),
      listBoxRoutes(boxId).catch(() => null),
      getBoxUse(boxId).catch(() => null),
    ])
      .then(([f, l, g, r, u]) => {
        if (cancelled) return;
        setFiles(f.files || []);
        setLines(l.lines || []);
        setGroups(g ? g.groups || [] : []);
        setProposals(g ? g.proposals || [] : []);
        setGroupLimits(g ? g.limits || null : null);
        setSavedRoutes(r ? r.routes || [] : []);
        setUseFound(u ? u.proposals || [] : []);
        setRouteLimits(r ? r.limits || null : null);
      })
      .catch((err) => {
        if (!cancelled) onError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [boxId]);

  // Messages fade away on their own.
  useEffect(() => {
    if (!notice.text) return;
    const t = setTimeout(() => setNotice({ text: "", info: false }), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const say = (text, info = false) => setNotice({ text, info });

  // Replace a line that is already on screen (same id), otherwise add it.
  function upsertLine(line) {
    setLines((prev) => (prev.some((x) => x.id === line.id) ? prev.map((x) => (x.id === line.id ? line : x)) : [...prev, line]));
  }

  async function handleCreate(aId, bId) {
    say("");
    try {
      // Drawing over an AI line makes it yours: the server returns the same line, now kind "u".
      upsertLine(await createBoxLine(boxId, aId, bId, ""));
    } catch (err) {
      say(err.message);
    }
  }

  async function handleDelete(lineId) {
    say("");
    try {
      await deleteBoxLine(boxId, lineId);
      setLines((prev) => prev.filter((l) => l.id !== lineId));
    } catch (err) {
      say(err.message);
    }
  }

  async function handlePromote(lineId) {
    say("");
    try {
      upsertLine(await promoteBoxLine(boxId, lineId));
    } catch (err) {
      say(err.message);
    }
  }

  function upsertGroup(g) {
    setGroups((prev) => (prev.some((x) => x.id === g.id) ? prev.map((x) => (x.id === g.id ? g : x)) : [...prev, g]));
  }

  async function handleDeleteGroup(groupId) {
    say("");
    try {
      await deleteBoxGroup(boxId, groupId);
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
    } catch (err) {
      say(err.message);
    }
  }

  async function handlePromoteGroup(groupId) {
    say("");
    try {
      upsertGroup(await promoteBoxGroup(boxId, groupId));
    } catch (err) {
      say(err.message);
    }
  }

  async function handleRenameGroup(groupId, name) {
    say("");
    try {
      upsertGroup(await renameBoxGroup(boxId, groupId, name));
    } catch (err) {
      say(err.message);
    }
  }

  async function reloadGroups() {
    const g = await listBoxGroups(boxId);
    setGroups(g.groups || []);
    setProposals(g.proposals || []);
    setGroupLimits(g.limits || null);
  }

  async function handleSuggest() {
    if (suggesting) return;
    say("");
    setSuggesting(true);
    setSuggestReceipt(null);
    try {
      const r = await suggestBoxGroups(boxId);
      setSuggestReceipt(r.receipt || null);
      await reloadGroups();
      const n = (r.proposals || []).length;
      say(
        n
          ? `${n} proposal${n === 1 ? "" : "s"} waiting for your approval. Open Proposals to review.`
          : "Nothing worth proposing right now.",
        true
      );
    } catch (err) {
      say(err.message);
      setSuggestReceipt(err.receipt || null);
    } finally {
      setSuggesting(false);
    }
  }

  // Resolves to true when it worked, so an open editor knows whether to close.
  async function handleApproveProposal(id, updates) {
    say("");
    setBusyProposalId(id);
    try {
      await approveBoxGroup(boxId, id, updates || {});
      await reloadGroups();
      say("Approved. It is now one of your groups.", true);
      return true;
    } catch (err) {
      say(err.message);
      return false;
    } finally {
      setBusyProposalId(null);
    }
  }

  async function handleDismissProposal(id) {
    say("");
    setBusyProposalId(id);
    try {
      await deleteBoxGroup(boxId, id);
      setProposals((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      say(err.message);
    } finally {
      setBusyProposalId(null);
    }
  }

  async function handleEditGroupFiles(id, fileIds) {
    say("");
    try {
      await editBoxGroupFiles(boxId, id, fileIds);
      await reloadGroups();
      return true;
    } catch (err) {
      say(err.message);
      return false;
    }
  }

  // IM-5b: routes. Their lines are always today's lines, so "broken" follows every change on this page.
  const routes = useMemo(() => savedRoutes.map((r) => withLines(r, lines)), [savedRoutes, lines]);
  const spot = useMemo(() => spotlightWithRoutes(spotlight, routes), [spotlight, routes]);

  const useProposals = useMemo(() => liveProposals(useFound, lines, routes), [useFound, lines, routes]);

  async function handleApproveUse(p, as) {
    if (as === "route") {
      await handlePinRoute(p.route.files.map((f) => f.id));
      return;
    }
    say("");
    try {
      upsertLine(await createBoxLine(boxId, p.a_id, p.b_id, USE_LABEL));
      say("Line drawn. It is one of your lines now.", true);
    } catch (err) {
      say(err.message);
    }
  }

  async function handleDismissUse(p) {
    say("");
    try {
      await dismissUseProposal(boxId, p);
      setUseFound((prev) => prev.filter((x) => proposalKey(x) !== proposalKey(p)));
    } catch (err) {
      say(err.message);
    }
  }

  async function handleFindRoute(aId, bId) {
    say("");
    try {
      return await findBoxRoutes(boxId, aId, bId);
    } catch (err) {
      say(err.message);
      return null;
    }
  }

  async function handlePinRoute(fileIds) {
    say("");
    try {
      const r = await pinBoxRoute(boxId, fileIds);
      setSavedRoutes((prev) => [...prev, r]);
      say(`Pinned as “${r.name}”. Chat can follow it now.`, true);
      return true;
    } catch (err) {
      say(err.message);
      return false;
    }
  }

  async function handleRenameRoute(id, name) {
    say("");
    try {
      const r = await renameBoxRoute(boxId, id, name);
      setSavedRoutes((prev) => prev.map((x) => (x.id === id ? { ...x, name: r.name } : x)));
      return true;
    } catch (err) {
      say(err.message);
      return false;
    }
  }

  async function handleDeleteRoute(id) {
    say("");
    try {
      await deleteBoxRoute(boxId, id);
      setSavedRoutes((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      say(err.message);
    }
  }

  async function handleRescan() {
    if (scanning) return;
    say("");
    setScanning(true);
    try {
      const r = await rescanBoxLines(boxId);
      if (r.status === "busy") {
        say("A scan is already running. Try again in a moment.", true);
      } else {
        const [fresh, freshGroups] = await Promise.all([listBoxLines(boxId), listBoxGroups(boxId).catch(() => null)]);
        setLines(fresh.lines || []);
        if (freshGroups) {
          setGroups(freshGroups.groups || []);
          setProposals(freshGroups.proposals || []);
        }
        say(
          r.added || r.removed || r.updated
            ? `AI lines: ${r.added || 0} added, ${r.removed || 0} removed.`
            : "No changes. The AI lines are up to date.",
          true
        );
      }
    } catch (err) {
      say(err.message);
    } finally {
      setScanning(false);
    }
  }

  const shared = {
    files,
    lines,
    groups,
    onCreateLine: handleCreate,
    onDeleteLine: handleDelete,
    onPromoteLine: handlePromote,
    onDeleteGroup: handleDeleteGroup,
    onPromoteGroup: handlePromoteGroup,
    onRenameGroup: handleRenameGroup,
    onEditGroupFiles: handleEditGroupFiles,
    proposals,
    groupLimits,
    suggesting,
    busyProposalId,
    onSuggest: handleSuggest,
    onApproveProposal: handleApproveProposal,
    onDismissProposal: handleDismissProposal,
    useProposals,
    onApproveUse: handleApproveUse,
    onDismissUse: handleDismissUse,
    onRescan: handleRescan,
    scanning,
    spotlight: loading ? null : spot,
  };
  // A route needs at least three files.
  const routeProps =
    routeLimits && files.length >= (routeLimits.min_files ?? 3)
      ? {
          routes,
          limits: routeLimits,
          files,
          lines,
          onFind: handleFindRoute,
          onPin: handlePinRoute,
          onRename: handleRenameRoute,
          onDelete: handleDeleteRoute,
        }
      : null;
  const showRoutesTab = isMobile && !!routeProps && mobileTab === "routes";

  return (
    <section className="wf-page wf-graphpage" aria-label="Workforce graph">
      <div className="bx-header">
        <button type="button" className="btn-bare bx-icon-btn" onClick={onBack} title="Back to workforce">
          <Icon icon={ArrowLeft} size={14} />
        </button>
        <div className="bx-title">{title} · {isMobile ? "Map" : "Graph"}</div>
      </div>
      {onAskMap && !loading && files.length > 0 && (
        <form
          className="bx-askmap"
          onSubmit={(e) => {
            e.preventDefault();
            const q = mapQuestion.trim();
            if (q) onAskMap(q.slice(0, 2000));
          }}
        >
          <input
            className="bx-input"
            value={mapQuestion}
            maxLength={2000}
            onChange={(e) => setMapQuestion(e.target.value)}
            placeholder={isMobile ? "How many AI lines are there?" : "Ask about this graph, e.g. how many AI lines are there?"}
            aria-label={`Ask about this ${isMobile ? "map" : "graph"}`}
          />
          <button className="bx-btn primary small" type="submit" disabled={!mapQuestion.trim()}
            title="Opens a new chat with this workforce. An outline of it (file names, lines with their labels, groups) goes with the question.">
            Ask about this {isMobile ? "map" : "graph"}
          </button>
        </form>
      )}
      {spotlight && !loading && (
        <AnswerSpotlight spotlight={spot} files={files} onClear={onClearSpotlight} onBackToAnswer={onBackToAnswer} />
      )}
      <ReceiptRow receipt={suggestReceipt} />
      <div className={`wf-graph-stage ${isMobile ? "scroll" : ""}`}>
        {notice.text && (
          <div className={`bx-graph-notice ${notice.info ? "info" : ""}`} {...press(() => say(""))}>{notice.text}</div>
        )}
        {loading && <div className="bx-muted" style={{ padding: 24 }}>Loading…</div>}
        {!loading && files.length < 2 && (
          <div className="bx-muted" style={{ padding: 24 }}>Add at least two files to see a graph.</div>
        )}
        {!loading && files.length >= 2 && !isMobile && <BoxGraph key={look + document.documentElement.dataset.tone} {...shared} routeProps={routeProps} />}
        {!loading && isMobile && routeProps && (
          <div className="bx-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={!showRoutesTab} className={`bx-tab ${showRoutesTab ? "" : "on"}`}
              onClick={() => setMobileTab("map")}>Neighbours</button>
            <button type="button" role="tab" aria-selected={showRoutesTab} className={`bx-tab ${showRoutesTab ? "on" : ""}`}
              onClick={() => setMobileTab("routes")}>Routes{routes.length > 0 && <span className="bx-count-badge">{routes.length}</span>}</button>
          </div>
        )}
        {showRoutesTab && (
          <RoutesPanel
            {...routeProps}
            onOpenFile={(id) => {
              setFocusId(id);
              setMobileTab("map");
            }}
          />
        )}
        {!loading && files.length >= 2 && isMobile && !showRoutesTab && (
          <BoxNeighbours {...shared} focusId={focusId} onFocus={setFocusId} />
        )}
      </div>
    </section>
  );
}