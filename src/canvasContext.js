// Canvas C1: lets a code block deep inside an answer open the canvas. null = no canvas here (incognito).
import { createContext } from "react";
export const OpenInCanvas = createContext(null);
// Canvas C3: what the cards under the answers need: { items, loaded, onOpen(id), onChanges(id, version) }.
export const CanvasCards = createContext(null);
