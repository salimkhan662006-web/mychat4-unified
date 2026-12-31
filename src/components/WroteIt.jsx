// The line under an answer: which model wrote it, how hard it thought, and whether it searched the web.
// An old message without a saved model gets no line. `provider` is what App saves: "qwen4" or "qwen4 · high".
const LEVELS = { mid: "Mid", high: "High", max: "Max" };

export default function WroteIt({ provider, models, did, regenerated, children }) {
  if (!provider) return null;
  const [id, level] = provider.split(" · ");
  const name = (models || []).find((m) => m.id === id)?.label || id;
  return (
    <div className="provider-tag">
      <b>{name}</b> {LEVELS[level] ? `(${LEVELS[level]} thinking) ` : ""}{did}
      {regenerated && <span className="msg-regen-tag"> · regenerated</span>}
      {children}
    </div>
  );
}
