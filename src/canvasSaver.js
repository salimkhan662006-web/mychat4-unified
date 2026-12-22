// Canvas C1: saves what you type. It lives outside the screen on purpose: closing the canvas or opening another
// chat never throws unsaved text away. One saver per open canvas; a clean one is dropped when its screen closes.
//   * waits for a short pause in typing, but never longer than MAX_WAIT while you keep typing;
//   * one save at a time, each with the `rev` it was based on;
//   * a failed save keeps the text and says why. Conflict = the canvas was changed in another tab or device.
import { saveCanvas } from "./api";
import { storable } from "./canvasKinds";

const PAUSE = 1500;
const MAX_WAIT = 8000;
const savers = new Map();

class CanvasSaver {
  constructor(doc, send) {
    this.id = doc.id;
    this.lang = doc.lang;
    this.send = send;
    this.listener = null;
    this.gone = false;
    this.running = null;
    this.timer = null;
    this.load(doc);
  }

  // Takes over the server's copy: first load, going back to a version, or "Load the newest".
  load(doc) {
    clearTimeout(this.timer);
    this.timer = null;
    this.since = 0;
    this.text = this.saved = doc.content;
    this.rev = doc.rev;
    this.version = doc.version;
    this.maxChars = doc.max_chars || this.maxChars || 200000;
    this.set("saved");
  }

  set(status, message = "") {
    this.status = status; // saved | dirty | saving | error | conflict
    this.message = message;
    if (this.listener) this.listener({ status, message, version: this.version, rev: this.rev });
  }

  get dirty() {
    return this.text !== this.saved;
  }

  edit(text) {
    this.text = text;
    if (this.status === "conflict") return; // the person decides first
    if (!this.dirty && !this.running) {
      clearTimeout(this.timer);
      this.since = 0;
      this.set("saved");
      return;
    }
    if (this.running) return; // it looks again when it is done
    if (this.status !== "dirty") this.set("dirty");
    this.schedule();
  }

  schedule() {
    const now = Date.now();
    if (!this.since) this.since = now;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), Math.max(Math.min(PAUSE, this.since + MAX_WAIT - now), 0));
  }

  // Saves now. Resolves true when everything typed so far is on the server.
  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.running) {
      await this.running;
      return this.dirty ? this.flush() : true;
    }
    if (this.gone || this.status === "conflict") return !this.dirty;
    if (!this.dirty) return true;
    if (this.text.length > this.maxChars) {
      this.set("error", `This is too long for a canvas: ${this.text.length.toLocaleString()} of ${this.maxChars.toLocaleString()} characters.`);
      return false;
    }
    this.since = 0;
    this.running = this.saveOnce(this.text);
    let ok;
    try {
      ok = await this.running;
    } finally {
      this.running = null;
    }
    if (this.gone) return false;
    if (ok && this.dirty) {
      this.set("dirty");
      this.schedule(); // typed while it was saving
      return false;
    }
    if (ok) {
      this.set("saved");
      if (!this.listener) savers.delete(this.id);
    }
    return ok;
  }

  async saveOnce(text) {
    this.set("saving");
    try {
      const done = await this.send(this.id, this.rev, storable(text));
      if (this.gone) return false;
      this.rev = done.rev;
      this.version = done.version;
      this.saved = text;
      return true;
    } catch (err) {
      // No status = the request never got through (offline, or the server is waking up).
      const why = err.status ? err.message : "Not saved: no connection. Your text is still here.";
      if (!this.gone) this.set(err.status === 409 ? "conflict" : "error", why);
      return false;
    }
  }

  // The person chose their own text over the newer copy: save it on top of the newest rev.
  async keepMine(newest) {
    this.rev = newest.rev;
    this.version = newest.version;
    this.saved = newest.content;
    this.set(this.dirty ? "dirty" : "saved");
    return this.flush();
  }

  dispose() {
    this.gone = true;
    this.listener = null;
    clearTimeout(this.timer);
    if (savers.get(this.id) === this) savers.delete(this.id);
  }
}

// The saver of a canvas that was just loaded. Unsaved text from earlier in this visit wins over the loaded copy.
export function saverFor(doc, send = saveCanvas) {
  const kept = savers.get(doc.id);
  if (kept && (kept.dirty || kept.running)) return kept;
  if (kept) {
    kept.load(doc);
    return kept;
  }
  const s = new CanvasSaver(doc, send);
  savers.set(doc.id, s);
  return s;
}

// The screen closes: save what is left. Without unsaved text the saver goes at once.
export function leaveSaver(saver) {
  saver.listener = null;
  if (saver.dirty || saver.running) saver.flush();
  else if (savers.get(saver.id) === saver) savers.delete(saver.id);
}

export const hasUnsaved = () => [...savers.values()].some((s) => s.dirty);
export const flushAll = () => savers.forEach((s) => { if (s.dirty && s.status !== "conflict") s.flush(); });
export const forgetSavers = () => [...savers.values()].forEach((s) => s.dispose());
export const forgetSaver = (id) => savers.get(id)?.dispose();
