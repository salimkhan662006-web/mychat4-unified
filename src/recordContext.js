// NeoXA: the column "Answer record" beside the chat. `host` is the element an answer draws its record in, `shown` the
// answer it belongs to. Without a host every answer keeps its own lines under it, as in the other aesthetics.
import { createContext, useContext } from "react";

export const RecordColumn = createContext({ host: null, shown: null, show: () => {} });

export function useRecord(id) {
  const column = useContext(RecordColumn);
  return { inColumn: !!column.host, here: !!column.host && column.shown === id, host: column.host, show: () => column.show(id) };
}
