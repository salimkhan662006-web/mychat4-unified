// NeoXA: the column "Answer record" beside the chat. `host` is the element an answer draws its record in, `shown` the
// answer it belongs to. Without a host every answer keeps its own lines under it, as in the other aesthetics.
import { createContext } from "react";

export const RecordColumn = createContext({ host: null, shown: null, show: () => {} });
