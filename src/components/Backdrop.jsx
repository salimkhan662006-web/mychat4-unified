// What is behind the app: the smoke of RedroseX, the valley of KashirAX the city of
// NeoXA or the chart of AcentXE (their pictures are in styles/<id>.css).
import SmokeBackground from "./SmokeBackground";
import { useLook } from "../useLook";

export default function Backdrop() {
  const look = useLook();
  if (look === "kashirax") return <div className="kx-scene" aria-hidden="true" />;
  if (look === "neoxa") return <div className="nx-scene" aria-hidden="true" />;
  if (look === "acentxe") return <div className="ax-scene" aria-hidden="true" />;
  return <SmokeBackground />;
}
