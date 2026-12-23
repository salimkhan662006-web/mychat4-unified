// The preview address of the Canvas (C2). This is a SECOND Cloudflare Worker, NOT a part of the site:
// Vite never builds it. Paste this whole file into the Worker "isahiriai-preview" and press Deploy.
//
// It holds two small pages and no data, no keys and no login. The canvas shows one of them in a frame and hands it
// the code to run. Code written by an AI must never run on isahiriai.in, because the login is kept there.
//   * "/" runs a web page (C2), "/python" runs a Python script (C5);
//   * POLICY: the code can't load or send anything over the network;
//   * sandbox: it has no origin of its own, opens no windows and can't touch the page around it;
//   * only the two addresses in APP may show this page or hand it code.

const APP = ["https://isahiriai.in", "https://www.isahiriai.in"];

const POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "media-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "form-action 'none'", // forms may be used inside the page, but never sent anywhere
  "base-uri 'none'",
  "webrtc 'block'", // no browser obeys this yet, see noCalls()
  `frame-ancestors ${APP.join(" ")}`,
  "sandbox allow-scripts allow-forms",
].join("; ");

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": POLICY,
  "Permissions-Policy":
    "accelerometer=(), camera=(), clipboard-read=(), clipboard-write=(), display-capture=(), geolocation=(), gyroscope=(), microphone=(), midi=(), payment=(), publickey-credentials-get=(), serial=(), usb=()",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-DNS-Prefetch-Control": "off",
  "X-Robots-Tag": "noindex",
  "Cache-Control": "public, max-age=300",
};

// Runs inside the frame. It is kept as text on purpose: Cloudflare may rewrite the code of a Worker, but not a text.
// So no backticks in here.
const FRAME = String.raw`
(function () {
  const APP = ${JSON.stringify(APP)};
  if (window.parent === window) {
    document.body.textContent = "This address only shows canvas previews (version 4).";
    return;
  }
  let port = null;

  // ---- What the canvas console shows. Text only, limited in size and speed. ----
  const MAX_TEXT = 2000;
  const MAX_BATCH = 100;
  let batch = [];
  let dropped = 0;
  let timer = null;
  const later = window.setTimeout.bind(window);
  const post = (message) => port.postMessage(message);

  function flush() {
    timer = null;
    post({ type: "log", lines: batch, dropped });
    batch = [];
    dropped = 0;
  }

  function say(level, text, line) {
    if (batch.length >= MAX_BATCH) dropped += 1;
    else batch.push({ level, text: String(text).slice(0, MAX_TEXT), line: line || 0 });
    if (!timer) timer = later(flush, 100);
  }

  function show(value) {
    try {
      if (typeof value === "string") return value;
      if (value instanceof Error) return value.name + ": " + value.message;
      if (value instanceof Element) return value.outerHTML.slice(0, 200);
      if (typeof value === "function") return "function " + (value.name || "(no name)");
      if (value && typeof value === "object") {
        const seen = new WeakSet();
        const text = JSON.stringify(value, (key, v) => {
          if (v && typeof v === "object") {
            if (seen.has(v)) return "(again)";
            seen.add(v);
          }
          return typeof v === "bigint" ? v + "n" : v;
        });
        return text === undefined ? String(value) : text;
      }
      return String(value);
    } catch {
      return "(can't be shown)";
    }
  }

  // Video-call connections are the one way out that the policy can't close, so they are taken away. An inner frame
  // would bring them back. It could load nothing here anyway, so frames are removed before they start.
  function noCalls() {
    for (const name of ["RTCPeerConnection", "webkitRTCPeerConnection", "WebTransport"]) {
      Object.defineProperty(window, name, { value: undefined });
    }
    const noFrames = (root) => {
      for (const el of root.querySelectorAll("iframe, frame, object, embed")) {
        el.remove();
        say("warn", "Blocked: a page inside the page. The preview shows one page only.");
      }
    };
    const watch = (root) => new MutationObserver(() => noFrames(root)).observe(root, { childList: true, subtree: true });
    watch(document);
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (options) {
      const root = attach.call(this, options);
      watch(root);
      return root;
    };
  }

  // Chrome counts the lines of an error from the start of its script. The canvas shows lines of the whole page.
  let scripts = [];
  function findScripts(html) {
    let from = 0;
    for (const s of new DOMParser().parseFromString(html, "text/html").scripts) {
      const at = s.text ? html.indexOf(s.text, from) : -1;
      if (at < 0) {
        scripts.push(null);
        continue;
      }
      scripts.push({ first: html.slice(0, at).split("\n").length, count: s.text.split("\n").length });
      from = at + s.text.length;
    }
  }

  function pageLine(e) {
    if (!navigator.userAgentData || !e.lineno) return 0; // other browsers count differently: better no line than a wrong one
    // onclick="..." has its own count. Only the place that failed matters, which is the first "at" of the stack.
    const failed = String(e.error?.stack).split("\n").find((l) => /^\s*at /.test(l)) || "";
    if (/at (?:(?:HTML|SVG)[A-Za-z]*Element\.)?on[a-z]+ /.test(failed)) return 0;
    const running = document.currentScript;
    const real = scripts.filter(Boolean);
    const s = running ? scripts[[...document.scripts].indexOf(running)] : real.length === 1 ? real[0] : null;
    return s && e.lineno <= s.count ? s.first + e.lineno - 1 : 0;
  }

  function prepare() {
    for (const level of ["log", "info", "warn", "error", "debug", "table", "dir"]) {
      const real = console[level];
      const shown = level === "warn" || level === "error" ? level : "log";
      console[level] = (...values) => {
        say(shown, values.map(show).join(" "));
        real.apply(console, values);
      };
    }
    console.clear = () => {
      batch = [];
      post({ type: "clear" });
    };
    // Message windows are blocked here. They go to the console, and a question is answered with "yes".
    window.alert = (text = "") => say("log", "Message: " + show(text));
    window.confirm = (text = "") => (say("log", "Question: " + show(text) + " (answered with OK)"), true);
    window.prompt = (text = "", value = "") => (say("log", "Question: " + show(text) + ' (answered with "' + show(value) + '")'), String(value));
    // A page without an origin has no storage, and many pages stop at that. This one lasts until the next run.
    for (const name of ["localStorage", "sessionStorage"]) {
      const kept = new Map();
      const store = {
        getItem: (k) => (kept.has(String(k)) ? kept.get(String(k)) : null),
        setItem: (k, v) => void kept.set(String(k), String(v)),
        removeItem: (k) => void kept.delete(String(k)),
        clear: () => kept.clear(),
        key: (n) => [...kept.keys()][n] ?? null,
      };
      Object.defineProperty(window, name, {
        configurable: true,
        value: new Proxy(store, {
          get: (s, k) => (k === "length" ? kept.size : k in s ? s[k] : kept.get(k)),
          set: (s, k, v) => (s.setItem(k, v), true),
          deleteProperty: (s, k) => (s.removeItem(k), true),
          has: (s, k) => k in s || kept.has(k),
          ownKeys: () => [...kept.keys()],
          getOwnPropertyDescriptor: (s, k) =>
            kept.has(k) ? { value: kept.get(k), writable: true, enumerable: true, configurable: true } : undefined,
        }),
      });
    }
  }

  // After document.open(), which takes every earlier listener away.
  function listen() {
    addEventListener("error", (e) => {
      if (e.message) say("error", e.message, pageLine(e));
    });
    addEventListener("unhandledrejection", (e) => say("error", "Not handled: " + show(e.reason)));
    document.addEventListener("securitypolicyviolation", (e) => {
      const what = /^https?:/.test(e.blockedURI) ? e.blockedURI.slice(0, 200) : e.effectiveDirective;
      say("warn", "Blocked: " + what + ". The preview has no internet, so everything must be inside the page.");
    });
    addEventListener("load", () => post({ type: "loaded" }));
  }

  addEventListener("message", function start(e) {
    if (port || e.source !== window.parent || !APP.includes(e.origin)) return;
    if (!e.data || e.data.type !== "run" || typeof e.data.html !== "string" || !e.ports[0]) return;
    removeEventListener("message", start);
    port = e.ports[0];
    prepare();
    findScripts(e.data.html);
    document.open();
    noCalls();
    listen();
    document.write(e.data.html);
    document.close();
  });
  window.parent.postMessage({ type: "canvas-preview-ready" }, "*"); // says nothing but "ready"
})();
`;

const page = (script) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Canvas preview</title></head><body><script>${script}</script></body></html>`;

// ==== Canvas C5: Python ====
// Python itself (Pyodide) does not come from the internet: the canvas hands its files over together with the script.
// So this page needs no network either. The script runs in a thread of its own: an endless loop can't freeze the
// app, and Stop ends it at once. blob: is needed to start that thread; only this page may use it.
const PYTHON_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  "worker-src blob:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "webrtc 'block'",
  `frame-ancestors ${APP.join(" ")}`,
  "sandbox allow-scripts",
].join("; ");

// Python code: runs the script like "python script.py" does, and says what went wrong and on which line.
const RUNNER = String.raw`
import io, json, os, sys, traceback
from pyodide.ffi import can_run_sync, run_sync

NAME = "script.py"

class Keyboard(io.TextIOBase):
    encoding = "utf-8"
    def readable(self):
        return True
    def isatty(self):
        return True
    def readline(self, size=-1):
        if not can_run_sync():
            raise RuntimeError("This browser can't pause a script to wait for typed text, so input() doesn't work here. A newer browser may be able to.")
        sys.stdout.flush()
        return run_sync(ask()) + "\n"
    def read(self, size=-1):
        raise io.UnsupportedOperation("sys.stdin.read() doesn't work here. Use input() to ask for one line.")

def hint(e, text):
    if any(part in text for part in ("/urllib/request.py", "/http/client.py", "/socket.py", "/ssl.py")):
        return "\nThere is no internet here, so a script can't load or send anything.\n"
    if isinstance(e, ModuleNotFoundError):
        return "\nOnly the modules that belong to Python itself can be used here, not extra packages. Windows (tkinter, pygame) can't be shown.\n"
    if isinstance(e, RuntimeError) and "start new thread" in str(e):
        return "\nThreads can't be started here.\n"
    return ""

def run(code):
    os.environ["NO_COLOR"] = "1"
    sys.stdin = Keyboard()
    sys.argv = [NAME]
    with open(NAME, "w", encoding="utf-8") as f:  # so that a traceback can show the lines
        f.write(code)
    main = sys.modules["__main__"].__dict__
    main.update(__name__="__main__", __file__=NAME)
    failed = None
    try:
        exec(compile(code, NAME, "exec", dont_inherit=True), main)
    except SystemExit as e:
        if e.code not in (None, 0):
            failed = {"text": ("Exit code " + str(e.code) if isinstance(e.code, int) else str(e.code)) + "\n", "line": 0}
    except BaseException as e:
        tb = e.__traceback__
        while tb and tb.tb_frame.f_code.co_filename != NAME:
            tb = tb.tb_next
        line = 0
        if isinstance(e, SyntaxError) and e.filename == NAME:
            line = e.lineno or 0
        else:
            step = tb
            while step:
                if step.tb_frame.f_code.co_filename == NAME:
                    line = step.tb_lineno
                step = step.tb_next
        text = "".join(traceback.format_exception(type(e), e, tb))
        last = traceback.format_exception_only(type(e), e)[-1].strip()
        failed = {"text": text[-8000:] + hint(e, text), "line": line, "last": last[:400]}
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.flush()
        except Exception:
            pass
    return json.dumps(failed)
`;

const MAX_OUTPUT = 200000; // characters of one run

// The thread. It gets { loader, engine, lock, wasm, library, code } once, and later the lines a person types.
const PYTHON_THREAD = String.raw`
const RUNNER = ${JSON.stringify(RUNNER)};
let answer = null;
let sent = 0;

function say(kind, text) {
  if (!text || sent > ${MAX_OUTPUT}) return;
  sent += text.length;
  postMessage({ type: "out", kind, text });
}

function writer(kind) {
  const decoder = new TextDecoder();
  return { isatty: true, write: (bytes) => (say(kind, decoder.decode(bytes, { stream: true })), bytes.length) };
}

const asModule = (text) => import(URL.createObjectURL(new Blob([text], { type: "text/javascript" })));

// Pyodide wants a module thread. Chrome refuses one in a page without an origin, so this is a plain thread that
// only imports modules. Pyodide looks for this function to tell the two apart.
self.importScripts = undefined;

async function start({ loader, engine, lock, wasm, library, code }) {
  // Pyodide asks for its two big files by address. They are already here.
  self.fetch = async (url) => {
    const name = String(url);
    if (name.endsWith(".wasm")) return new Response(wasm, { headers: { "Content-Type": "application/wasm" } });
    if (name.endsWith(".zip")) return new Response(library);
    throw new TypeError("There is no internet here.");
  };
  const { loadPyodide } = await asModule(loader);
  const { default: createPyodideModule } = await asModule(engine);
  const python = await loadPyodide({
    indexURL: "https://python.invalid/", // never asked: see fetch above
    createPyodideModule,
    lockFileContents: { info: JSON.parse(lock).info, packages: {} }, // no extra packages
  });
  python.setStdout(writer("out"));
  python.setStderr(writer("err"));
  const own = python.toPy({});
  own.set("ask", () => new Promise((resolve) => {
    answer = resolve;
    postMessage({ type: "ask" });
  }));
  python.runPython(RUNNER, { globals: own });
  postMessage({ type: "running" });
  // Safari before 27 can't pause Python. There a script runs too, only input() says that it needs a newer browser.
  const run = own.get("run");
  const failed = JSON.parse("Suspending" in WebAssembly ? await run.callPromising(code) : run(code));
  postMessage({ type: "done", failed });
}

onmessage = ({ data }) => {
  if (data.type === "answer") {
    answer?.(String(data.text));
    answer = null;
  } else {
    start(data).catch((e) => postMessage({ type: "broken", text: String(e?.message || e) }));
  }
};
`;

// The page in the frame. It starts the thread and passes its words on, limited in size and speed. The script could
// send messages of its own, so nothing the thread says is trusted.
const PYTHON_FRAME = String.raw`
(function () {
  const APP = ${JSON.stringify(APP)};
  if (window.parent === window) {
    document.body.textContent = "This address only shows canvas previews (version 4).";
    return;
  }
  addEventListener("message", function start(e) {
    const files = e.data;
    if (e.source !== window.parent || !APP.includes(e.origin)) return;
    if (!files || files.type !== "python" || typeof files.code !== "string" || !e.ports[0]) return;
    removeEventListener("message", start);
    const port = e.ports[0];
    let batch = [];
    let total = 0;
    let timer = null;

    function flush() {
      clearTimeout(timer);
      timer = null;
      if (batch.length) port.postMessage({ type: "out", parts: batch });
      batch = [];
    }
    function end(message) {
      thread.terminate();
      flush();
      port.postMessage(message);
    }

    const thread = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(PYTHON_THREAD)}], { type: "text/javascript" })));
    thread.onerror = (e) => end({ type: "broken", text: String(e.message || "Python could not be started.").slice(0, 500) });
    thread.onmessage = ({ data }) => {
      if (data?.type === "out") {
        const kind = data.kind === "err" ? "err" : "out";
        const text = String(data.text).slice(0, Math.max(0, ${MAX_OUTPUT} - total));
        const last = batch[batch.length - 1];
        if (last && last.kind === kind) last.text += text;
        else batch.push({ kind, text });
        total += text.length || 1; // an empty message counts too
        if (total >= ${MAX_OUTPUT}) return end({ type: "toomuch" });
        if (!timer) timer = setTimeout(flush, 100);
      } else if (data?.type === "ask" || data?.type === "running") {
        flush();
        port.postMessage({ type: data.type });
      } else if (data?.type === "done") {
        const f = data.failed;
        end({ type: "done", failed: f ? { text: String(f.text).slice(-9000), line: Number(f.line) || 0, last: String(f.last || "").slice(0, 400) } : null });
      } else if (data?.type === "broken") {
        end({ type: "broken", text: String(data.text).slice(0, 500) });
      }
    };
    port.onmessage = ({ data }) => {
      if (data?.type === "answer") thread.postMessage({ type: "answer", text: String(data.text).slice(0, 10000) });
    };
    thread.postMessage(files, [files.wasm, files.library]);
  });
  window.parent.postMessage({ type: "canvas-preview-ready" }, "*");
})();
`;

const PAGES = {
  "/": [page(FRAME), POLICY],
  "/python": [page(PYTHON_FRAME.replaceAll("</script", "<\\/script")), PYTHON_POLICY],
};

export default {
  fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405 });
    const found = PAGES[new URL(request.url).pathname];
    if (!found) return new Response("Not found", { status: 404 });
    return new Response(found[0], { headers: { ...HEADERS, "Content-Security-Policy": found[1] } });
  },
};
