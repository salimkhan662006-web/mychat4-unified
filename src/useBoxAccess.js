// The files of a workforce and the lines between them, for the drawings of NeoXA and AcentXE. `version` = read again.
import { useEffect, useState } from "react";
import { listBoxFiles, listBoxLines } from "./api";

// { files: null, lines: [] } until they are here
export function useBoxAccess(boxId, version) {
  const [got, setGot] = useState(null); // { box, files, lines }
  useEffect(() => {
    let left = false;
    Promise.all([listBoxFiles(boxId), listBoxLines(boxId).catch(() => ({ lines: [] }))])
      .then(([f, l]) => !left && setGot({ box: boxId, files: f.files || [], lines: l.lines || [] }))
      .catch((err) => console.warn("Access record unavailable (non-fatal):", err.message)); // the list of files shows the error itself
    return () => { left = true; };
  }, [boxId, version]);
  return got?.box === boxId ? got : { files: null, lines: [] };
}
