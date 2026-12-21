// UP-3: a video, read by the AI as stills. Everything here happens in this browser.
// The video is played silently in memory, STILLS pictures are taken spread evenly across it, and each is drawn on a
// canvas and saved as a NEW JPEG of at most MAX_SIDE pixels on its long side (exactly like pictureEncode.js).
// Only those stills are uploaded. The video file, its sound, its name and its hidden data (location, camera)
// never leave this device. The AI is told the stills come from one video, at which times, and that there is no sound.

import { fitSize } from "./pictureEncode";
import { MAX_VIDEO_SECONDS } from "./uploadRoute";

export const STILLS = 8;
export const MAX_SIDE = 1024;
const QUALITY = 0.82;
const SEEK_TIMEOUT_MS = 8000;

// Pure: where to take the stills (seconds, rounded to 0.1). Short clips get fewer stills (about one per second).
export function stillTimes(duration, n = STILLS) {
  const d = Number(duration);
  if (!Number.isFinite(d) || d <= 0) return [0];
  const count = Math.max(1, Math.min(n, Math.ceil(d)));
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(Math.round(((d * i) / count) * 10) / 10);
  }
  return out;
}

// Pure: "0:42", "10:00"
export function clock(seconds) {
  const t = Math.max(Math.round(Number(seconds) || 0), 0);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

function waitFor(video, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("timeout"));
    }, SEEK_TIMEOUT_MS);
    function ok() {
      cleanup();
      resolve();
    }
    function bad() {
      cleanup();
      reject(new Error("error"));
    }
    function cleanup() {
      clearTimeout(timer);
      video.removeEventListener(event, ok);
      video.removeEventListener("error", bad);
    }
    video.addEventListener(event, ok);
    video.addEventListener("error", bad);
  });
}

const CANT_PLAY = "This browser can't play this video, so IsahiriAI can't read it. Try an MP4 file.";

// Returns { stills: [{ blob, width, height }], seconds, at: [seconds] }, or throws with a plain message.
export async function takeStills(file, n = STILLS) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  try {
    video.src = url;
    try {
      await waitFor(video, "loadeddata");
    } catch {
      throw new Error(CANT_PLAY);
    }
    let seconds = video.duration;
    if (!Number.isFinite(seconds)) {
      // Some recorded WebM files don't say their length until you jump to the end.
      try {
        video.currentTime = 1e7;
        await waitFor(video, "seeked");
      } catch {
        // falls through to the check below
      }
      seconds = video.duration;
    }
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("This video's length can't be read, so IsahiriAI can't read it. Try an MP4 file.");
    if (seconds > MAX_VIDEO_SECONDS) throw new Error(`This video is ${clock(seconds)} long. Videos can be up to ${clock(MAX_VIDEO_SECONDS)}.`);
    if (!video.videoWidth || !video.videoHeight) throw new Error("This file has no picture track (only sound), so there is nothing to read.");

    const at = stillTimes(seconds, n);
    const { width, height } = fitSize(video.videoWidth, video.videoHeight, MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const stills = [];
    for (const t of at) {
      video.currentTime = Math.min(t, Math.max(seconds - 0.05, 0));
      try {
        await waitFor(video, "seeked");
      } catch {
        throw new Error(CANT_PLAY);
      }
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(video, 0, 0, width, height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
      if (!blob) throw new Error("A still from this video couldn't be prepared. Try another video.");
      stills.push({ blob, width, height });
    }
    return { stills, seconds: Math.min(Math.round(seconds * 10) / 10, MAX_VIDEO_SECONDS), at };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
