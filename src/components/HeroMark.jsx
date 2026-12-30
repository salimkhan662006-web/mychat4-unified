import { useLook } from "../useLook";

// The big wordmark on an empty new chat: on a phone in every aesthetic, in NeoXA on a computer too.
export default function HeroMark({ text }) {
  const neo = useLook() === "neoxa";
  return (
    <div className="hero">
      <div className="hero-mark">Isahiri<span>AI</span></div>
      {neo && <div className="nx-hero-name">NeoXA.</div>}
      <div className="hero-sub">{text}</div>
    </div>
  );
}
