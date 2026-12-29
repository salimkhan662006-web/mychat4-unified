// What is behind the app: the smoke of RedroseX, or the valley of KashirAX (the picture is in styles/kashirax.css).
import SmokeBackground from "./SmokeBackground";
import { useLook } from "../useLook";

export default function Backdrop() {
  return useLook() === "kashirax" ? <div className="kx-scene" aria-hidden="true" /> : <SmokeBackground />;
}
