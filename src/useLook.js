import { useAppearance } from "./AppearanceContext";
import { lookOf } from "./looks";

// The id of the aesthetic that is on: "redrosex", "kashirax"...
export const useLook = () => lookOf(useAppearance().settings.look);
