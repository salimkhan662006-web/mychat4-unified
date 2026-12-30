// A regenerated answer takes the place of the old one, and an edited message takes the place of the old message and
// everything after it. Nothing is deleted: what was replaced hangs on the new message as `older`, a list of earlier
// versions (each a list of messages). `messages` holds only what counts now, so only that is sent to the AI.
// In the database the new row says which row it `replaces`; foldRows works the replacement out again on opening a chat.

const isAnswer = (m) => m?.role === "assistant" && m.type === "text" && !m.isGreeting && !m.canvas;

// `gone` = what is replaced. Notes of the app are dropped; "Approve this file" cards belong to fresh answers only.
function withOlder(message, gone) {
  const [first, ...rest] = gone.filter((m) => !m.isGreeting).map((m) => ({ ...m, askBox: undefined }));
  if (!first) return message;
  const { older = [], ...plain } = first;
  return { ...message, older: [...older, [plain, ...rest]] };
}

// Puts `added` in the place of message `at`. An answer replaces one answer; a message of the person replaces
// everything from there on (an attached document stays: it is still attached).
function put(messages, at, added) {
  const [first, ...rest] = added;
  if (first.role === "assistant") {
    return [...messages.slice(0, at), withOlder(first, [messages[at]]), ...rest, ...messages.slice(at + 1)];
  }
  const tail = messages.slice(at);
  const docs = tail.filter((m) => m.type === "doc-card");
  return [...messages.slice(0, at), ...docs, withOlder(first, tail.filter((m) => m.type !== "doc-card")), ...rest];
}

// `ids` = the ids the replaced message can have (on this screen, in the database). When it is not on the screen any
// more, because another chat was opened, the screen stays as it is.
export function replaceMessage(messages, ids, added) {
  const at = messages.findIndex((m) => ids.includes(m.id));
  return at < 0 ? messages : put(messages, at, added);
}

// The messages of a saved chat, oldest first, with every replacement applied.
export function foldRows(rows) {
  let list = [];
  for (const { replaces, ...m } of rows) {
    let at = replaces ? list.findIndex((x) => x.id === replaces || x.older?.some((v) => v[0].id === replaces)) : -1;
    // Before "replaces" was saved, a regenerated answer simply followed the old one.
    if (at < 0 && m.regenerated && isAnswer(list[list.length - 1])) at = list.length - 1;
    list = at < 0 ? [...list, m] : put(list, at, [m]);
  }
  return list;
}

// What is drawn. `picks` = { message id: index of the earlier version the person looks at }. `replacing` = the message
// being replaced right now: it steps aside while the AI works and comes back by itself when that fails.
export function shownMessages(messages, picks, replacing) {
  const out = [];
  for (const m of messages) {
    if (replacing && m.id === replacing.id) {
      if (replacing.text === undefined) continue; // an answer
      out.push({ ...m, older: undefined, content: replacing.text });
      break;
    }
    const count = m.older?.length || 0;
    if (!count) {
      out.push(m);
      continue;
    }
    const pick = picks[m.id];
    const old = Number.isInteger(pick) && pick < count ? m.older[pick] : null;
    const versions = { owner: m.id, at: old ? pick : count, count: count + 1 };
    if (!old) {
      out.push({ ...m, versions });
      continue;
    }
    const [first, ...rest] = old;
    out.push({ ...first, versions, past: true }, ...shownMessages(rest, picks, null).map((x) => ({ ...x, past: true })));
    if (first.role === "user") break; // what follows belongs to the newest version
  }
  return out;
}
