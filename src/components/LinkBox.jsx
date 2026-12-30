// The box under a normal chat answer that lists its links. The AI wrote them without looking them up, so the box says so
// and offers "Check links": our server opens each page and says which exist. Nothing is saved: after the chat is opened
// again the marks are gone, and a new check costs nothing. MessageBubble keeps the results, because a dead link is also
// crossed out in the text.
import { useState } from "react";
import { Link2 } from "lucide-react";
import Icon from "./Icon";
import { LinkRing } from "./AcentParts";
import { useLook } from "../useLook";
import { checkLinks } from "../api";
import { MAX_AT_ONCE, addressParts, isDead, linkCount, linkKey, linkMark } from "../linkMarks";

const SHOWN = 4; // more links than this start folded

function Row({ url, result, yours }) {
  const { site, rest } = addressParts(url);
  const mark = result && linkMark(result);
  return (
    <li className="link-row">
      <div className="link-line">
        <a className={`link-address ${isDead(result) ? "dead" : ""}`} href={url} target="_blank" rel="noopener noreferrer nofollow">
          <b>{site}</b>{rest}
        </a>
        {mark && <span className={`check-mark link-mark ${mark.tone}`}>{mark.label}</span>}
      </div>
      {yours && <div className="check-hint">You gave this link.</div>}
      {mark && <div className="check-hint" dir="auto">{mark.text}</div>}
      {result?.mark === "gone" && rest && (
        <a className="link-front" href={new URL(url).origin} target="_blank" rel="noopener noreferrer nofollow">Open the front page of {site}</a>
      )}
    </li>
  );
}

export default function LinkBox({ links, given, hasFiles, results, onResults }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [all, setAll] = useState(false);
  const acent = useLook() === "acentxe";
  const left = links.filter((u) => !results.has(u));
  const some = results.size > 0;
  const folded = !all && !some && links.length > SHOWN + 1;
  const isYours = (u) => given.has(linkKey(u));
  const fromAI = links.filter((u) => !isYours(u)).length;

  async function run(urls) {
    setBusy(true);
    setError("");
    try {
      const got = await checkLinks(urls.slice(0, MAX_AT_ONCE));
      const next = new Map(left.length ? results : []);
      for (const r of got) next.set(r.url, r);
      onResults(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const source = hasFiles ? "from memory or from your files" : "from memory";
  return (
    <section className="link-box" aria-label="Links in this answer">
      <div className="link-head">
        <Icon icon={Link2} size={14} />
        <span>{links.length === 1 ? "1 link" : `${links.length} links`} {some && !left.length ? "checked" : "in this answer"}</span>
        {some && <span className="link-count">{linkCount(links.filter((u) => results.has(u)).map((u) => results.get(u)))}</span>}
      </div>
      {fromAI > 0 && (
        <div className="check-hint">
          The AI wrote {fromAI === 1 ? "this" : "these"} {source}. It did not look {fromAI === 1 ? "it" : "them"} up{some ? "." : ", so a page may not exist."}
        </div>
      )}
      {acent && <LinkRing links={links} results={results} />}
      <ul className="link-rows">
        {(folded ? links.slice(0, SHOWN) : links).map((u) => <Row key={u} url={u} result={results.get(u)} yours={isYours(u)} />)}
      </ul>
      {folded && <button type="button" className="link-more" onClick={() => setAll(true)}>Show all {links.length} links</button>}
      <button type="button" className="check-btn" onClick={() => run(left.length ? left : links)} disabled={busy}>
        {busy ? "Checking\u2026" : !some ? (links.length === 1 ? "Check link" : "Check links") : left.length ? `Check the other ${left.length}` : "Check again"}
      </button>
      <div className="check-hint" role="status">
        {busy
          ? "Opening the pages. This can take up to 20 seconds."
          : some
            ? "\u201cPage opens\u201d means that the page exists. It does not mean that the page is right or safe."
            : `Opens ${links.length === 1 ? "the page" : "each page"} from our server. The sites don\u2019t learn who you are.`}
      </div>
      {error && <div className="check-error" role="alert">{error}</div>}
    </section>
  );
}
