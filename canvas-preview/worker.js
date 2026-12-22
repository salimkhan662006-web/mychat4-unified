// The preview address of the Canvas (C2). This is a SECOND Cloudflare Worker, NOT a part of the site:
// Vite never builds it. Paste this whole file into the Worker "isahiriai-preview" and press Deploy.
//
// It holds one small page and no data, no keys and no login. The canvas shows that page in a frame and hands it
// the code to run. Code written by an AI must never run on isahiriai.in, because the login is kept there.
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
    document.body.textContent = "This address only shows canvas previews (version 2).";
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

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Canvas preview</title></head><body><script>${FRAME}</script></body></html>`;

export default {
  fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405 });
    if (new URL(request.url).pathname !== "/") return new Response("Not found", { status: 404 });
    return new Response(PAGE, { headers: HEADERS });
  },
};
