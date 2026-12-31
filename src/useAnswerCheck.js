// "Check this answer": one press, for a web-search answer (AnswerCheck.jsx) and a workforce answer (FileCheck.jsx).
// The result is kept here and not in the chat's messages, because a change there scrolls the chat to its end.
import { useState } from "react";
import { checkAnswer } from "./api";
import { checkFrom } from "./answerCheck";

/** saved = the check that came with a reopened chat; getId = async () => the answer's id in the database, or null. */
export function useAnswerCheck(saved, getId) {
  const [fresh, setFresh] = useState(null); // what the server answered to this press
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(null); // Exodus step 5: the receipt of a check that gave no result

  async function run() {
    setBusy(true);
    setError("");
    setFailed(null);
    try {
      const id = await getId(); // an answer that has just arrived is still being saved
      if (!id) throw new Error("This answer couldn't be saved, so it can't be checked.");
      const data = await checkAnswer(id);
      if (!checkFrom(data.check)) throw new Error("The server didn't answer properly. Please try again in a moment.");
      setFresh(data);
    } catch (err) {
      setError(err.message);
      setFailed(err.receipt || null);
    } finally {
      setBusy(false);
    }
  }

  const check = checkFrom(fresh?.check) || saved;
  return { check, fresh, busy, error, run, receipt: fresh?.receipt || failed || (typeof check?.receipt === "string" ? { id: check.receipt } : null) };
}
