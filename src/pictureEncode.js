// UP-2b: prepares a picture for the AI to read, in the browser, before anything is uploaded.
// The picture is drawn on a canvas and saved as a NEW JPEG, at most MAX_SIDE pixels on its long side.
// A canvas keeps only the pixels, so everything hidden in the original file (camera, date, GPS location)
// is left behind. Transparent parts get a white background. The original file never leaves the browser.

export const MAX_SIDE = 1568;
export const MAX_PICTURES = 2;
export const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
const QUALITY = 0.85;

// Pure: the size to draw at (never larger than the original).
export function fitSize(width, height, maxSide = MAX_SIDE) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

async function decode(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // fall through to <img>
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Returns { blob, width, height } of the clean JPEG, or throws with a plain message.
export async function preparePicture(file) {
  // UP-3: GIF too (its first frame is drawn), and files the system gave no type but whose name says picture.
  const okType = /^image\/(jpeg|png|webp|gif)$/.test(file?.type || "");
  const okName = !file?.type && /\.(jpe?g|jfif|png|webp|gif)$/i.test(file?.name || "");
  if (!file || !(okType || okName)) {
    throw new Error("Pick a JPEG, PNG, WebP or GIF picture.");
  }
  let source;
  try {
    source = await decode(file);
  } catch {
    throw new Error("This picture couldn't be opened. Try another one.");
  }
  const { width, height } = fitSize(source.width, source.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  if (typeof source.close === "function") source.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
  if (!blob) throw new Error("This picture couldn't be prepared. Try another one.");
  return { blob, width, height };
}
