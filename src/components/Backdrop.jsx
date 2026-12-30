// What is behind the app: the smoke of RedroseX, the valley of KashirAX, the city of
// NeoXA (NeoScene.jsx) or the chart of AcentXE (their pictures are in styles/<id>.css).
import SmokeBackground from "./SmokeBackground";
import NeoScene from "./NeoScene";
import { useLook } from "../useLook";

export default function Backdrop({ busy }) {
  const look = useLook();
  if (look === "kashirax") return <div className="kx-scene" aria-hidden="true" />;
  if (look === "neoxa") return <NeoScene busy={busy} />;
  if (look === "acentxe") return <div className="ax-scene" aria-hidden="true" />;
  return <SmokeBackground />;
}
