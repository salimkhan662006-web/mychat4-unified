// Exodus step 2: the GitHub card of a workforce. Connect a repository, look at its files, approve what the AI may see.
// Until the person presses "Let the AI see", nothing of the repository is copied. This card only reads. Changes: RepoChange.jsx.
import { useState, useEffect, useRef } from "react";
import { ChevronDown, ChevronRight, ExternalLink, Lock, X } from "lucide-react";
import Icon from "./Icon";
import FlagList from "./FlagList";
import { confirmDialog } from "../confirm";
import { rememberBox } from "../githubReturn";
import { roomFor } from "../boxUpload";
import { baseName, byFolder, canPick, copyAll, keptAway, startsTicked, STATE_TEXT } from "../repoPick";
import {
  startGithub, finishGithub, connectRepo, changeRepo, disconnectRepo, listRepoBranches, checkRepo, mayChangeRepo, copyRepoFiles, askRepoFilesAgain,
  listBoxFiles, deleteBoxFile, rescanBoxLines,
} from "../api";

const OPEN_UP_TO = 25; // a short list starts with its folders open
const SKIPPED_SHOWN = 8;

function toGithub(url) {
  if (!String(url).startsWith("https://github.com/")) throw new Error("The server gave a wrong address for GitHub.");
  window.location.assign(url);
}

function Tick({ checked, some, label, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.indeterminate = !!some && !checked;
  }, [some, checked]);
  return <input ref={ref} type="checkbox" checked={checked} aria-label={label} {...rest} />;
}

export default function BoxRepo({ boxId, repo, onRepo, back, onBackDone, onError, onChanged }) {
  const linked = repo.connected;
  const [off, setOff] = useState(null); // why the AI can't send changes to this repository at the moment (step 3b)
  const isLinked = !!linked;
  useEffect(() => {
    if (!isLinked) return undefined;
    let left = false;
    mayChangeRepo(boxId)
      .then((d) => !left && setOff(d.off || null))
      .catch((err) => console.warn("Could not ask whether changes are on (non-fatal):", err.message));
    return () => { left = true; };
  }, [boxId, isLinked]);
  const [busy, setBusy] = useState(""); // what is happening right now, in words
  const [choice, setChoice] = useState(null); // { repos, more, login, install_url } after the GitHub sign-in
  const [find, setFind] = useState("");
  const [list, setList] = useState(null); // the answer of the last check
  const [picked, setPicked] = useState(new Set());
  const [open, setOpen] = useState(new Set()); // folders that show their files
  const [room, setRoom] = useState(Infinity);
  const [branches, setBranches] = useState(null);
  const [rule, setRule] = useState("");
  const [flagged, setFlagged] = useState([]);
  const [report, setReport] = useState(null);
  const [progress, setProgress] = useState(null); // { n, total }
  const listRef = useRef(null); // the list on screen, for steps that started before it changed
  const stopRef = useRef(false);
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopRef.current = true; // leaving the workforce stops the copying after the files on their way
    };
  }, []);

  // Runs one step, shows what it is doing, and puts a problem at the top of the page.
  async function run(words, work) {
    if (busy) return;
    onError("");
    setBusy(words);
    try {
      await work();
    } catch (err) {
      if (aliveRef.current) onError(err.message);
    } finally {
      if (aliveRef.current) setBusy("");
    }
  }

  function showList(got) {
    if (!aliveRef.current) return;
    onRepo({ ready: got.ready, connected: got.connected, manage_url: got.manage_url });
    // A file that was in the last list keeps the person's tick, or its missing tick, as long as it is still waiting.
    const before = new Map((listRef.current?.files || []).map((f) => [f.path, f.state]));
    setPicked((now) => new Set(got.files.filter((f) => canPick(f) && (before.get(f.path) === f.state ? now.has(f.path) : startsTicked(f))).map((f) => f.path)));
    if (!listRef.current && got.files.length <= OPEN_UP_TO) setOpen(new Set(byFolder(got.files).map((g) => g.folder)));
    listRef.current = got;
    setList(got);
  }

  async function readList() {
    const [got, files] = await Promise.all([checkRepo(boxId), listBoxFiles(boxId)]);
    if (aliveRef.current) setRoom(roomFor(files.limits));
    showList(got);
  }

  // ---------- Connecting ----------
  const signIn = () => run("Opening GitHub…", async () => {
    const { url } = await startGithub(boxId);
    rememberBox(boxId);
    toGithub(url);
  });

  function pickAtGithub() {
    rememberBox(boxId);
    toGithub(choice.install_url);
  }

  useEffect(() => {
    if (!back) return;
    onBackDone();
    if (back.error) {
      onError(back.error === "access_denied" ? "You cancelled the sign-in at GitHub. Nothing was connected." : "GitHub could not finish the sign-in. Press Connect GitHub again.");
    } else if (back.code && back.state) {
      run("Asking GitHub for your repositories…", async () => {
        const got = await finishGithub(back.code, back.state);
        if (aliveRef.current) setChoice(got);
      });
    } else if (back.chosen && !linked) {
      signIn(); // repositories were picked: GitHub sends the person straight back with the list
    }
  }, [back]);

  const connect = (r) => run(`Connecting ${r.full_name}…`, async () => {
    const got = await connectRepo(boxId, r.ticket);
    if (!aliveRef.current) return;
    onRepo(got);
    setChoice(null);
    setBusy("Reading the file list…");
    await readList();
  });

  async function disconnect() {
    if (!(await confirmDialog({
      title: "Disconnect this repository?",
      message: `Every file that came from ${linked.full_name} is deleted from this workforce, together with its lines and any change you made to it here. Nothing changes on GitHub. A canvas you opened from such a file stays.`,
      confirmLabel: "Disconnect",
    }))) return;
    run("Disconnecting…", async () => {
      const got = await disconnectRepo(boxId);
      if (!aliveRef.current) return;
      setList(null);
      listRef.current = null;
      setFlagged([]);
      setReport(null);
      setBranches(null);
      onRepo({ ready: got.ready, connected: null });
      onChanged();
    });
  }

  // ---------- Branch and rules ----------
  const loadBranches = () => run("Loading the branches…", async () => {
    const got = await listRepoBranches(boxId);
    if (aliveRef.current) setBranches(got.branches);
  });

  const setBranch = (branch) => run("Reading the file list…", async () => {
    await changeRepo(boxId, { branch });
    listRef.current = null; // another branch is another list
    setFlagged([]);
    await readList();
  });

  // A rule that starts with / means exactly this one file or folder. Every rule goes to the server first; it deletes the copies the rule covers.
  const setRules = (rules) => run("Saving your rules…", async () => {
    const got = await changeRepo(boxId, { leave_out: rules });
    if (got.removed) onChanged();
    if (aliveRef.current) onRepo({ ready: got.ready, connected: got.connected, manage_url: got.manage_url });
    await readList();
  });

  function addRules(more) {
    const now = linked.leave_out;
    setRules([...now, ...more.filter((r) => !now.includes(r))]);
  }

  function leaveOutFlagged(items) {
    setFlagged((all) => all.filter((x) => !items.includes(x)));
    addRules(items.map((x) => `/${x.name}`));
  }

  // ---------- Approving ----------
  const copy = (paths, hide = false) => run("Copying…", async () => {
    stopRef.current = false;
    setReport(null);
    setProgress({ n: 0, total: paths.length });
    const got = await copyAll(paths, {
      copy: (some) => copyRepoFiles(boxId, list.commit, some, hide),
      onProgress: (n, total) => aliveRef.current && setProgress({ n, total }),
      shouldStop: () => stopRef.current,
    });
    if (got.done) {
      if (aliveRef.current) setProgress({ scanning: true });
      await rescanBoxLines(boxId).catch((err) => console.warn("Re-scan after copying failed:", err.message));
    }
    if (!aliveRef.current) return;
    setProgress(null);
    if (got.done) onChanged();
    setFlagged((all) => [...all.filter((x) => !paths.includes(x.name)), ...got.flagged]);
    setReport(got);
    // The same version again: what is approved now, and what is still waiting. A failure here must not hide the first problem.
    await readList().catch((err) => { if (!got.error) got.error = err; });
    if (got.error) throw got.error;
  }).finally(() => aliveRef.current && setProgress(null));

  const removeGone = () => run("Removing…", async () => {
    try {
      for (const f of list.gone) await deleteBoxFile(boxId, f.id);
    } finally {
      onChanged();
    }
    await readList();
  });

  function tick(paths, on) {
    setPicked((now) => {
      const next = new Set(now);
      paths.forEach((p) => (on ? next.add(p) : next.delete(p)));
      return next;
    });
  }

  function toggleFolder(folder) {
    setOpen((now) => {
      const next = new Set(now);
      if (!next.delete(folder)) next.add(folder);
      return next;
    });
  }

  const status = busy && (
    <div className="bx-muted rp-status" role="status">
      {progress?.scanning ? "Looking for links between the files…"
        : progress ? `Copying and checking, ${progress.n} of ${progress.total} done…` : busy}
      {progress && !progress.scanning && (
        <button type="button" className="bx-btn ghost small" onClick={() => { stopRef.current = true; }}>Stop</button>
      )}
    </div>
  );

  // ---------- Not connected yet ----------
  if (!linked) {
    const words = find.trim().toLowerCase();
    const shown = choice?.repos.filter((r) => r.full_name.toLowerCase().includes(words)) || [];
    return (
      <div className="rp">
        {!choice && (
          <>
            <div className="bx-hint">
              Connect a repository from your GitHub account. You choose at GitHub which repositories IsahiriAI can reach. This
              connection only reads. A change is sent only after you approve its lines, and it needs a second permission from you at GitHub. The AI sees what is inside a file only after you
              approve it. In a chat it also gets the names of files that still wait for you, so it can ask for them. It never gets
              the names of files you leave out.
            </div>
            <button type="button" className="bx-btn primary" disabled={!!busy} onClick={signIn}>Connect GitHub</button>
          </>
        )}
        {status}
        {choice && (
          <>
            <div className="bx-hint">
              Signed in at GitHub as {choice.login}. {choice.repos.length ? "Which repository belongs to this workforce?" : "IsahiriAI can't reach any of your repositories yet. Choose them at GitHub; you come back here by yourself."}
            </div>
            {choice.repos.length > 8 && (
              <input className="bx-input rp-find" placeholder="Find a repository" aria-label="Find a repository" value={find} onChange={(e) => setFind(e.target.value)} />
            )}
            {choice.repos.length > 0 && (
              <div className="rp-repos">
                {shown.map((r) => (
                  <div key={r.full_name} className="rp-repo">
                    <span className="rp-repo-name">{r.full_name}{r.private && <Icon icon={Lock} size={11} className="ico-inline" />}</span>
                    <button type="button" className="bx-btn ghost small" disabled={!!busy} onClick={() => connect(r)}>Connect</button>
                  </div>
                ))}
                {!shown.length && <div className="bx-muted">No repository with this name.</div>}
              </div>
            )}
            {choice.more && <div className="bx-muted">Only the first {choice.repos.length} are shown. Give IsahiriAI fewer repositories at GitHub to see the others.</div>}
            <button type="button" className={`bx-btn ${choice.repos.length ? "ghost small" : "primary"}`} disabled={!!busy} onClick={pickAtGithub}>
              {choice.repos.length ? "Choose other repositories at GitHub" : "Choose repositories at GitHub"} <Icon icon={ExternalLink} size={12} className="ico-inline" />
            </button>
          </>
        )}
      </div>
    );
  }

  // ---------- Connected ----------
  const files = list?.files || [];
  const waitingPaths = files.filter((f) => canPick(f) && picked.has(f.path));
  const fresh = waitingPaths.filter((f) => f.state !== "changed").length;
  const count = waitingPaths.length;
  const seen = files.filter((f) => f.state === "seen" || f.state === "edited" || f.state === "changed").length;
  const kept = keptAway(list?.never);
  const tooMany = fresh > room;

  return (
    <div className="rp">
      <div className="rp-head">
        <div className="rp-repo-name">{linked.full_name}{linked.private && <Icon icon={Lock} size={11} className="ico-inline" />}</div>
        <div className="bx-row-meta">Connected as {linked.github_login}. IsahiriAI can only read it.</div>
        {off && <div className="rp-gone">{off}</div>}
        <div className="rp-branch">
          <span className="bx-row-meta">Branch</span>
          {branches ? (
            <select className="bx-select" aria-label="Branch" value={linked.branch} disabled={!!busy} onChange={(e) => setBranch(e.target.value)}>
              {[...new Set([linked.branch, ...branches])].map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          ) : (
            <>
              <b>{linked.branch}</b>
              <button type="button" className="btn-bare bx-link" disabled={!!busy} onClick={loadBranches}>Change</button>
            </>
          )}
        </div>
      </div>

      <button type="button" className={`bx-btn ${list ? "ghost small" : "primary"}`} disabled={!!busy} onClick={() => run("Reading the file list…", async () => { setReport(null); await readList(); })}>
        {list ? "Check GitHub again" : "Show the files"}
      </button>
      {status}

      {list && (
        <>
          <div className="rp-sum" role="status">
            The AI can see {seen} file{seen === 1 ? "" : "s"} of this repository.
            {files.some((f) => f.state === "new" || f.state === "changed") ? " Tick what it may see, then approve." : " Nothing new is waiting for you."}
          </div>
          {list.denied > 0 && (
            <div className="rp-gone">
              <span>In chats you said no to {list.denied} file{list.denied === 1 ? "" : "s"}, so the app doesn't ask for {list.denied === 1 ? "it" : "them"} again.</span>
              <button type="button" className="bx-btn ghost small" disabled={!!busy} onClick={() => run("Saving…", async () => { await askRepoFilesAgain(boxId); await readList(); })}>Ask again</button>
            </div>
          )}

          <div className="rp-tree">
            {byFolder(files).map(({ folder, files: all }) => {
              const can = all.filter(canPick);
              const on = can.filter((f) => picked.has(f.path)).length;
              const isOpen = open.has(folder);
              const label = folder ? `${folder}/` : "Top folder";
              return (
                <div key={folder} className="rp-folder">
                  <div className="rp-folder-row">
                    <Tick checked={can.length > 0 && on === can.length} some={on > 0} disabled={!can.length || !!busy} label={`All files in ${label}`}
                      onChange={(e) => tick(can.map((f) => f.path), e.target.checked)} />
                    <button type="button" className="btn-bare rp-folder-name" aria-expanded={isOpen} onClick={() => toggleFolder(folder)}>
                      <Icon icon={isOpen ? ChevronDown : ChevronRight} size={13} /> <span>{label}</span>
                      <span className="bx-row-meta">{all.length} file{all.length === 1 ? "" : "s"}{can.length ? `, ${on} ticked` : ""}</span>
                    </button>
                    {folder && <button type="button" className="btn-bare bx-link" disabled={!!busy} onClick={() => addRules([`/${folder}/`])}>Leave out</button>}
                  </div>
                  {isOpen && all.map((f) => (
                    <div key={f.path} className="rp-file">
                      <label>
                        <Tick checked={canPick(f) ? picked.has(f.path) : f.state !== "taken"} disabled={!canPick(f) || !!busy} label={f.path}
                          onChange={(e) => tick([f.path], e.target.checked)} />
                        <span className="rp-file-name">{baseName(f.path)}</span>
                        {f.state !== "new" && <span className={`rp-state ${f.state}`}>{STATE_TEXT[f.state]}</span>}
                      </label>
                      {f.state !== "taken" && <button type="button" className="btn-bare bx-link" disabled={!!busy} onClick={() => addRules([`/${f.path}`])}>Leave out</button>}
                    </div>
                  ))}
                </div>
              );
            })}
            {!files.length && <div className="bx-muted">There is no file here the AI could read.</div>}
          </div>
          {list.clutter_more > 0 && <div className="bx-muted">{list.clutter_more.toLocaleString()} more clutter files (installed packages, build results) are not shown.</div>}

          {count > 0 && (
            <div className="rp-approve">
              <button type="button" className="bx-btn primary" disabled={!!busy || tooMany} onClick={() => copy(waitingPaths.map((f) => f.path))}>
                {fresh ? `Let the AI see ${count} file${count === 1 ? "" : "s"}` : `Update ${count} file${count === 1 ? "" : "s"}`}
              </button>
              <div className="bx-hint">
                {tooMany
                  ? `There is room for ${room} more file${room === 1 ? "" : "s"}. Untick ${fresh - room}.`
                  : "Only now are these files copied. Each is checked first: a line that looks like a key or a personal detail stops the file until you decide."}
              </div>
            </div>
          )}
        </>
      )}

      <FlagList items={flagged} busy={!!busy} onHide={(items) => copy(items.map((x) => x.name), true)} onLeaveOut={leaveOutFlagged} />

      {report && !busy && (
        <div className="bx-upload-report" role="status">
          <div>{report.done} file{report.done === 1 ? "" : "s"} approved{report.stopped ? ", then you stopped" : ""}{report.skipped.length ? `, ${report.skipped.length} not copied:` : "."}</div>
          {report.skipped.slice(0, SKIPPED_SHOWN).map((s) => <div key={s.name} className="bx-upload-skip"><b>{s.name}</b>: {s.reason}</div>)}
          {report.skipped.length > SKIPPED_SHOWN && <div className="bx-upload-skip">and {report.skipped.length - SKIPPED_SHOWN} more</div>}
        </div>
      )}

      {list?.gone.length > 0 && (
        <div className="rp-gone">
          <div>{list.gone.length === 1 ? "1 file here is" : `${list.gone.length} files here are`} not in this branch any more: {list.gone.slice(0, 5).map((f) => f.path).join(", ")}{list.gone.length > 5 ? "…" : ""}</div>
          <button type="button" className="bx-btn ghost small" disabled={!!busy} onClick={removeGone}>Remove {list.gone.length === 1 ? "it" : "them"} here too</button>
        </div>
      )}

      {kept.length > 0 && (
        <details className="rp-kept">
          <summary>Kept away from the AI: {kept.reduce((n, k) => n + list.never[k.kind].count, 0)} files, never downloaded</summary>
          {kept.map((k) => (
            <div key={k.kind} className="bx-hint"><b>{k.text}</b><br />{k.paths.join(", ")}{k.more > 0 ? ` and ${k.more} more` : ""}</div>
          ))}
        </details>
      )}

      <div className="bx-section-label">Your "leave out" rules</div>
      <div className="bx-hint">
        A file under a rule is never downloaded, and a copy that is already here is deleted. Write a folder (notes/), an ending
        (*.csv) or one file (src/plan.md). Files that hold keys, such as .env, are always left out.
        A file you approve can still mention a left-out file: if your README names it, the AI can read its name and what the README says about it.
      </div>
      {linked.leave_out.length > 0 && (
        <div className="rp-rules">
          {linked.leave_out.map((r) => (
            <span key={r} className="rp-rule">{r}
              <button type="button" className="btn-bare" aria-label={`Remove the rule ${r}`} disabled={!!busy} onClick={() => setRules(linked.leave_out.filter((x) => x !== r))}><Icon icon={X} size={11} /></button>
            </span>
          ))}
        </div>
      )}
      <form className="rp-add" onSubmit={(e) => { e.preventDefault(); if (rule.trim() && !busy) { addRules([rule.trim()]); setRule(""); } }}>
        <input className="bx-input" aria-label="New rule" placeholder="notes/ or *.csv" maxLength={200} autoComplete="off" autoCapitalize="none" spellCheck={false} value={rule} onChange={(e) => setRule(e.target.value)} />
        <button type="submit" className="bx-btn ghost small" disabled={!rule.trim() || !!busy}>Leave out</button>
      </form>

      <div className="rp-end">
        <button type="button" className="bx-btn danger small" disabled={!!busy} onClick={disconnect}>Disconnect</button>
        {repo.manage_url && <a className="bx-link" href={repo.manage_url} target="_blank" rel="noreferrer noopener">Manage access at GitHub <Icon icon={ExternalLink} size={11} className="ico-inline" /></a>}
      </div>
    </div>
  );
}
