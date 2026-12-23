// Canvas C5: the files of Python itself (Pyodide, an exact version in package.json). They come from this site and are
// only passed on to the preview address, never run here. About 13 MB, loaded the first time a script is run.
import loaderUrl from "pyodide/pyodide.mjs?url";
import engineUrl from "pyodide/pyodide.asm.mjs?url";
import wasmUrl from "pyodide/pyodide.asm.wasm?url";
import libraryUrl from "pyodide/python_stdlib.zip?url";
import lockUrl from "pyodide/pyodide-lock.json?url";

async function get(url, as) {
  const res = await fetch(url);
  // After an update of the site an old file is gone, and the site answers with its start page instead.
  if (!res.ok || res.headers.get("content-type")?.includes("text/html")) throw new Error("gone");
  return res[as]();
}

let files = null;
export function pythonFiles() {
  files ??= Promise.all([
    get(loaderUrl, "text"), get(engineUrl, "text"), get(lockUrl, "text"), get(wasmUrl, "arrayBuffer"), get(libraryUrl, "arrayBuffer"),
  ])
    .then(([loader, engine, lock, wasm, library]) => ({ loader, engine, lock, wasm, library }))
    .catch((err) => {
      files = null; // the next run tries again
      throw err;
    });
  return files;
}
