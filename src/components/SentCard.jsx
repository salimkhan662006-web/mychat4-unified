// Exodus step 3: the pull request a change became. Under a chat answer, and in the window of SendToGithub.jsx.
import { ExternalLink, GitPullRequest } from "lucide-react";
import Icon from "./Icon";
import { countFiles, pullUrl } from "../repoChange";

export default function SentCard({ sent }) {
  return (
    <div className="cv-card">
      <Icon icon={GitPullRequest} size={18} />
      <div className="cv-card-text">
        <strong>Pull request {sent.number}</strong>
        <small>{sent.full_name} · {countFiles(sent.files)}</small>
      </div>
      <a className="cv-btn rc-link" href={pullUrl(sent)} target="_blank" rel="noreferrer noopener">
        Open on GitHub <Icon icon={ExternalLink} size={12} className="ico-inline" />
      </a>
    </div>
  );
}
