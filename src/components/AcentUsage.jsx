// AcentXE: usage and limits as one page of tiles.
import { Bar, Units } from "./AcentParts";
import { aiName, requests } from "../aiNames";

const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 10000 ? `${Math.round(n / 1000)}k` : n.toLocaleString());

function Rows({ of, name }) {
  const rows = Object.entries(of).sort((a, b) => b[1].requests - a[1].requests);
  const most = Math.max(1, ...rows.map(([, s]) => s.requests));
  if (!rows.length) return <p>Nothing yet.</p>;
  return rows.map(([id, s]) => (
    <div key={id} className="ax-line">
      <b>{name(id)}</b><span>{requests(s.requests)}, {short(s.tokens)} tokens</span>
      <Bar part={s.requests} total={most} />
    </div>
  ));
}

export default function AcentUsage({ usage, limits, featureNames }) {
  const asked = usage.total_prompt_tokens, said = usage.total_completion_tokens;
  return (
    <>
      <div className="ax-band">
        <b>{usage.total_requests.toLocaleString()}</b><h1>request{usage.total_requests === 1 ? "" : "s"} answered</h1>
        <div className="ax-band-side"><b>{short(usage.total_tokens)}</b>tokens in total</div>
      </div>
      <section className="ax-tile">
        <div className="ax-head"><h2>What the tokens were for</h2></div>
        {asked + said > 0 && <div className="ax-split" aria-hidden="true"><i style={{ flexGrow: asked }} /><i style={{ flexGrow: said }} /></div>}
        <div className="ax-split-words">
          <div><b>{short(asked)}</b>Your questions, files and chat so far</div>
          <div><b>{short(said)}</b>The answers</div>
        </div>
      </section>
      <section className="ax-tile g">
        <div className="ax-head"><h2>Which AI answered</h2></div>
        <Rows of={usage.by_provider} name={aiName} />
      </section>
      <section className="ax-tile o">
        <div className="ax-head"><h2>What you used</h2></div>
        <Rows of={usage.by_endpoint} name={(id) => featureNames[id] || id} />
        <p>Only counts are kept, never the text of your messages.</p>
      </section>
      <section className="ax-tile m">
        <div className="ax-head"><h2>What is left today, for everyone</h2></div>
        <div className="ax-left">
          {Object.entries(limits.providers).map(([id, s]) => (
            <div key={id} className={s.percent_used >= 80 ? "m" : s.percent_used >= 50 ? "o" : "g"}>
              <Units total={100} on={Math.min(100, s.percent_used)} per={10} label={`${s.percent_used}% used`} />
              <div><strong>{aiName(id)}</strong><b>{s.remaining.toLocaleString()}</b>left of {s.cap.toLocaleString()}</div>
            </div>
          ))}
        </div>
        <p>A coloured square is one hundredth that is used up. {limits.reset_note}. When one AI is full, the chat moves on to the next.</p>
      </section>
    </>
  );
}
