// Turns a message row saved in the database back into the message object the
// chat draws — including the rich extras (tree/chart, search sources,
// generated-file preview) that used to disappear when you reloaded a chat.

import { cardFrom } from "./canvasAsk";
import { checkFrom } from "./answerCheck";
import { sentFrom } from "./repoChange";

export function messageFromRow(row) {
  const meta = row.meta && typeof row.meta === "object" ? row.meta : null;
  // `replaces` = the row this one stands in for (a regenerated answer, an edited message); see messageVersions.js.
  // Exodus step 5: only the receipt's id is saved with the answer. What it says comes from the server's own table.
  const receipt = typeof meta?.receipt === "string" ? { receipt: { id: meta.receipt } } : {};
  const base = { id: row.id, role: row.role, content: row.content, ...receipt, ...(meta?.replaces ? { replaces: meta.replaces } : {}) };

  if (meta?.type === "search-card") {
    return {
      ...base,
      type: "search-card",
      sources: Array.isArray(meta.sources) ? meta.sources : [],
      warning: meta.warning || null,
      savedId: row.id, // "Check this answer" needs the id in the database
      check: checkFrom(meta.check),
      provider: meta.provider,
    };
  }

  if (meta?.type === "doc-gen-card" && meta.plan && (meta.docType === "pptx" || meta.docType === "xlsx")) {
    return {
      ...base,
      type: "doc-gen-card",
      docType: meta.docType,
      plan: meta.plan,
      provider: meta.provider,
    };
  }

  return {
    ...base,
    type: "text",
    provider: meta?.provider,
    ...(meta?.regenerated === true ? { regenerated: true } : {}),
    structure: meta?.structure || null,
    // IM-5a: which file parts the AI was given and which the answer cited (never their text).
    ...(meta?.trace && Array.isArray(meta.trace.parts) ? { trace: meta.trace } : {}),
    // Exodus step 4: the marks of "Check this answer".
    ...(checkFrom(meta?.check) ? { check: checkFrom(meta.check) } : {}),
    // UP-2b: only the NUMBER of pictures is saved, never the pictures, so a reopened chat shows a placeholder.
    ...(Number.isInteger(meta?.pictures) && meta.pictures > 0 ? { picturesNotStored: Math.min(meta.pictures, 2) } : {}),
    // UP-3: only THAT a video was attached is saved (never a still), so a reopened chat shows a placeholder.
    ...(meta?.video === 1 ? { videoNotStored: true } : {}),
    // Canvas C3: which canvas this answer built or changed (ids and counts only).
    ...(cardFrom(meta?.canvas) ? { canvas: cardFrom(meta.canvas) } : {}),
    // Exodus step 3: the pull request this answer tells about.
    ...(sentFrom(meta?.sent) ? { sent: sentFrom(meta.sent) } : {}),
  };
}
