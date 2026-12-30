// Exodus step 3: the repository of this workforce. `version` = ask again.
// useRepoName: where changes can be sent to, or null. useLinkedRepo: the connected one, also while changes are switched off.
import { useEffect, useState } from "react";
import { mayChangeRepo } from "./api";

function useRepo(boxId, version) {
  const [got, setGot] = useState(null); // { box, name, linked }
  useEffect(() => {
    if (!boxId) return undefined;
    let left = false;
    mayChangeRepo(boxId)
      .then((d) => !left && setGot({ box: boxId, name: d.full_name || null, linked: d.repo || d.full_name || null }))
      .catch((err) => console.warn("Sending to GitHub is not offered (non-fatal):", err.message));
    return () => { left = true; };
  }, [boxId, version]);
  return got?.box === boxId ? got : null;
}

export const useRepoName = (boxId, version = 0) => useRepo(boxId, version)?.name || null;
export const useLinkedRepo = (boxId, version = 0) => useRepo(boxId, version)?.linked || null;
