// Exodus step 3b: "Change README.md?" The app asks this in the chat when a message asks for a change to a file of the
// connected repository, before the AI writes anything. The lines themselves are approved later, see RepoChange.jsx.
// ask.finish(true | false) lets the message go on (App.jsx askForChange).
import { useEffect, useRef } from "react";
import { FilePen } from "lucide-react";
import Icon from "./Icon";
import { baseName, folderOf } from "../repoPick";

export default function ChangeAsk({ ask }) {
  const { paths, fresh, full_name: repo } = ask;
  const cardRef = useRef(null);
  useEffect(() => {
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);
  const one = paths.length === 1;
  const title = one ? `${fresh.length ? "Create" : "Change"} ${baseName(paths[0])}?` : `Change these ${paths.length} files?`;
  return (
    <section className="ra-card" ref={cardRef} aria-label="The app waits for your yes or no">
      <div className="ra-title" role="status"><Icon icon={FilePen} size={15} />{title}</div>
      <div className="ra-note">
        In {repo}. If you say yes, the AI writes the change. You see every line before anything is sent to GitHub.
      </div>
      {(!one || folderOf(paths[0])) && (
        <ul className="ra-list">
          {paths.map((path) => (
            <li key={path} className="ra-file">
              <span className="ra-name">{baseName(path)}</span>
              {folderOf(path) && <span className="ra-folder">{folderOf(path)}/</span>}
              {!one && fresh.includes(path) && <span className="ra-why">new file</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="ra-actions">
        <button type="button" className="bx-btn primary" onClick={() => ask.finish(true)}>{one && fresh.length ? "Yes, create it" : `Yes, change ${one ? "it" : "them"}`}</button>
        <button type="button" className="bx-btn ghost" onClick={() => ask.finish(false)}>No, just answer</button>
      </div>
    </section>
  );
}
