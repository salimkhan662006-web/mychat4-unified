// Exodus step 3: the repository this workforce may send changes to, or null. `version` = ask again.
import { useEffect, useState } from "react";
import { mayChangeRepo } from "./api";

export function useRepoName(boxId, version = 0) {
  const [got, setGot] = useState(null); // { box, name }
  useEffect(() => {
    if (!boxId) return undefined;
    let left = false;
    mayChangeRepo(boxId)
      .then((d) => !left && setGot({ box: boxId, name: d.full_name || null }))
      .catch((err) => console.warn("Sending to GitHub is not offered (non-fatal):", err.message));
    return () => { left = true; };
  }, [boxId, version]);
  return got && got.box === boxId ? got.name : null; // boxId is undefined while a canvas loads
}
