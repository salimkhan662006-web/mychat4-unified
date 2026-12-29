// What is behind the app: the smoke of RedroseX, the valley of KashirAX or the city of
// NeoXA (their pictures are in styles/kashirax.css and styles/neoxa.css).
import SmokeBackground from "./SmokeBackground";
import { useLook } from "../useLook";

export default function Backdrop() {
  const look = useLook();
  if (look === "kashirax") return <div className="kx-scene" aria-hidden="true" />;
  if (look === "neoxa") return <div className="nx-scene" aria-hidden="true" />;
  return <SmokeBackground />;
}
