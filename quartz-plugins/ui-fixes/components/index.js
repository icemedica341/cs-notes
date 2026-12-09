// Local Quartz behaviour plugin: fixes client-state and navigation problems in the stock
// @quartz-community components used by cs-notes. It renders no markup; it only
// ships four afterDOMLoaded scripts.
//
// 1. TOC collapse state (tocStateScript)
//    @quartz-community/table-of-contents keeps the collapsed state only in DOM
//    classes. SPA navigation micromorphs the whole sidebar back to the server
//    markup, so a collapsed TOC re-expands on every note click. Persist the
//    preference in localStorage and re-apply it after each nav/render.
//
// 2. Explorer scroll isolation (explorerScrollScript)
//    @quartz-community/explorer calls scrollIntoView() on the active link after
//    each nav. The link lives in the scrollable .explorer-content, but
//    scrollIntoView also scrolls every scrollable ancestor including the window,
//    and quartz/styles/base.scss sets scroll-behavior: smooth, so loading or
//    clicking a note glides the article down by the link's offset. Redirect the
//    call to the sidebar scroller so the page scroll is never touched.
//
// 3. Link prefetch (linkPrefetchScript)
//    GitHub Pages answers each note HTML request with ~400-900ms TTFB from Asia,
//    so an SPA navigation that has to fetch its page can never feel instant. Warm
//    the HTTP cache (max-age=600) in the background: prefetch explorer links and
//    in-article links on idle, nearest-to-active first, and bump hovered links to
//    the front of the queue. A warmed navigation resolves in ~15ms instead of
//    ~450ms. Prefetches are aborted and the queue is dropped on click so they
//    never compete with the navigation itself. Skipped on saveData / 2G.
//
// 4. Page cache (pageCacheScript)
//    scripts/build-page-cache.mjs packs every rendered page into
//    public/static/pages.json (~0.6MB gzipped). The client loads it once and
//    answers SPA navigations from memory: a note click becomes ~50ms with zero
//    network requests. The prefetch is only the fallback for the first couple of
//    seconds and for slow connections where the bundle is skipped.
//
// NOTE: the client scripts below are embedded in template literals, so they must
// not contain backticks or ${ sequences.
export const tocStateScript = `(function () {
if (window.__tocStateFix) return;
window.__tocStateFix = true;
var KEY = "tocCollapsed";
function read() {
  try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; }
}
function write(v) {
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch (e) {}
}
function apply() {
  var want = read();
  var tocs = document.querySelectorAll(".toc");
  for (var i = 0; i < tocs.length; i++) {
    var header = tocs[i].querySelector(".toc-header");
    var content = tocs[i].querySelector(".toc-content");
    if (!header || !content) continue;
    if (header.classList.contains("collapsed") !== want) header.classList.toggle("collapsed", want);
    if (content.classList.contains("collapsed") !== want) content.classList.toggle("collapsed", want);
    header.setAttribute("aria-expanded", want ? "false" : "true");
  }
}
document.addEventListener("click", function (ev) {
  var target = ev.target;
  var header = target && target.closest ? target.closest(".toc-header") : null;
  if (!header) return;
  write(header.classList.contains("collapsed"));
});
document.addEventListener("nav", apply);
document.addEventListener("render", apply);
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
apply();
})();`;

export const explorerScrollScript = `(function () {
if (window.__explorerScrollFix) return;
window.__explorerScrollFix = true;
function scrollerOf(el) {
  var node = el.parentElement;
  while (node) {
    if (node.classList && node.classList.contains("explorer")) break;
    var cs = window.getComputedStyle(node);
    if (/(auto|scroll)/.test(cs.overflowY) && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  var root = el.closest(".explorer");
  return root ? (root.querySelector(".explorer-ul.overflow") || root.querySelector(".explorer-ul")) : null;
}
var proto = Element.prototype;
var original = proto.scrollIntoView;
proto.scrollIntoView = function () {
  var inExplorer = false;
  try { inExplorer = !!(this.closest && this.closest(".explorer")); } catch (e) {}
  if (!inExplorer) return original.apply(this, arguments);
  try {
    var container = scrollerOf(this);
    if (!container) return;
    var cr = container.getBoundingClientRect();
    var er = this.getBoundingClientRect();
    var target = container.scrollTop + (er.top - cr.top) - (container.clientHeight - er.height) / 2;
    if (isFinite(target)) container.scrollTop = target;
  } catch (e) {}
};
})();`;

export const linkPrefetchScript = `(function () {
if (window.__notePrefetch) return;
window.__notePrefetch = true;
var START_DELAY = 2600;
var MOBILE = !!(window.matchMedia && window.matchMedia("(max-width: 800px)").matches);
var MAX_CONCURRENCY = MOBILE ? 2 : 4;
var MAX_LINKS = 400;
var cache = Object.create(null);
var queue = [];
var active = new Map();
var timer = null;
var generation = 0;
var cooldownUntil = 0;
var cooldownTimer = null;
function slowConnection() {
  var c = navigator.connection;
  if (!c) return false;
  if (c.saveData) return true;
  return c.effectiveType === "slow-2g" || c.effectiveType === "2g" || c.effectiveType === "3g";
}
function basePath() {
  var p = document.body && document.body.dataset ? window.document.body.dataset.basepath || "" : "";
  return String(p).replace(/\\/+$/, "");
}
function normalize(href) {
  try {
    var u = new URL(href, window.location.href);
    u.hash = "";
    return u;
  } catch (e) {
    return null;
  }
}
function eligible(u) {
  if (!u || u.origin !== window.location.origin) return false;
  var path = u.pathname;
  var base = basePath();
  if (base && path.indexOf(base + "/") !== 0 && path !== base + "/") return false;
  if (path === window.location.pathname) return false;
  if (path.indexOf("/static/") !== -1) return false;
  if (/\\.(js|css|json|xml|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|otf|pdf|zip|map|txt)$/i.test(path)) return false;
  return true;
}
function explorerOrder() {
  var anchors = document.querySelectorAll(".explorer a[href]");
  var current = document.querySelector(".explorer a.active");
  var list = [];
  var activeIndex = -1;
  for (var i = 0; i < anchors.length && list.length < MAX_LINKS; i++) {
    var u = normalize(anchors[i].href);
    if (!eligible(u)) continue;
    if (anchors[i] === current) activeIndex = list.length;
    list.push(u.href);
  }
  if (activeIndex > 0) {
    var indexed = list.map(function (url, idx) { return { url: url, idx: idx }; });
    indexed.sort(function (a, b) {
      return Math.abs(a.idx - activeIndex) - Math.abs(b.idx - activeIndex);
    });
    list = indexed.map(function (entry) { return entry.url; });
  }
  return list;
}
function articleLinks() {
  var anchors = document.querySelectorAll("article a.internal[href]");
  var out = [];
  for (var i = 0; i < anchors.length; i++) {
    var u = normalize(anchors[i].href);
    if (eligible(u)) out.push(u.href);
  }
  return out;
}
function dedupePush(urls) {
  for (var i = 0; i < urls.length; i++) {
    if (!cache[urls[i]] && queue.indexOf(urls[i]) === -1) queue.push(urls[i]);
  }
}
function pump() {
  if (window.__notePrefetchDisabled) return;
  if (slowConnection() || window.document.hidden) return;
  if (Date.now() < cooldownUntil) {
    if (!cooldownTimer) {
      cooldownTimer = setTimeout(function () {
        cooldownTimer = null;
        pump();
      }, cooldownUntil - Date.now() + 250);
    }
    return;
  }
  while (queue.length > 0 && active.size < MAX_CONCURRENCY) {
    var url = queue.shift();
    if (cache[url]) continue;
    cache[url] = "queued";
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    if (controller) active.set(controller, url);
    (function (target, ctrl) {
      var options = { credentials: "same-origin", priority: "low" };
      if (ctrl) options.signal = ctrl.signal;
      window.fetch(target, options)
        .then(function (response) {
          if (response.status === 429 || response.status === 503) {
            cooldownUntil = Date.now() + 5000;
            delete cache[target];
            throw new Error("HTTP " + response.status);
          }
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.text();
        })
        .then(function () {
          cache[target] = true;
        })
        .catch(function () {
          if (ctrl && ctrl.signal && ctrl.signal.aborted) delete cache[target];
          else cache[target] = "failed";
        })
        .then(function () {
          if (ctrl) active.delete(ctrl);
          pump();
        });
    })(url, controller);
  }
}
function abortAll() {
  generation++;
  if (timer) clearTimeout(timer);
  timer = null;
  queue.length = 0;
  active.forEach(function (url, ctrl) {
    delete cache[url];
    try { ctrl.abort(); } catch (e) {}
  });
  active.clear();
}
function start(delay) {
  if (window.__notePrefetchDisabled) return;
  var g = ++generation;
  if (timer) clearTimeout(timer);
  timer = setTimeout(function () {
    timer = null;
    if (g !== generation || window.__notePrefetchDisabled) return;
    dedupePush(explorerOrder());
    dedupePush(articleLinks());
    pump();
  }, delay);
}
function hoverTarget(ev) {
  var target = ev.target;
  var anchor = target && target.closest ? target.closest("a[href]") : null;
  if (!anchor) return;
  var u = normalize(anchor.href);
  if (!eligible(u)) return;
  if (!cache[u.href] && queue.indexOf(u.href) === -1) queue.unshift(u.href);
  pump();
}
window.__abortNotePrefetch = abortAll;
document.addEventListener("pointerover", hoverTarget, true);
document.addEventListener("focusin", hoverTarget, true);
document.addEventListener("click", function (ev) {
  var target = ev.target;
  var anchor = target && target.closest ? target.closest("a[href]") : null;
  if (!anchor) return;
  var u = normalize(anchor.href);
  if (!u) return;
  if (u.origin !== window.location.origin) return;
  if (u.pathname === window.location.pathname) return;
  abortAll();
}, true);
document.addEventListener("prenav", abortAll);
document.addEventListener("nav", function () { start(700); });
document.addEventListener("visibilitychange", function () { if (!window.document.hidden) pump(); });
if (window.document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", function () { start(START_DELAY); });
} else {
  start(START_DELAY);
}
})();`;

export const pageCacheScript = `(function () {
if (window.__pageCache) return;
window.__pageCache = true;
var pages = Object.create(null);
var base = (window.document.body && window.document.body.dataset && window.document.body.dataset.basepath) || "";
var original = typeof window.fetch === "function" ? window.fetch.bind(window) : null;
if (!original) return;
var loading = false;
var loaded = false;
function slowConnection() {
  var c = navigator.connection;
  if (!c) return false;
  if (c.saveData) return true;
  return c.effectiveType === "slow-2g" || c.effectiveType === "2g" || c.effectiveType === "3g";
}
function keyOf(input) {
  try {
    var raw = typeof input === "string" ? input : (input && input.url) || "";
    if (!raw) return null;
    var abs = new URL(raw, window.location.href);
    if (abs.origin !== window.location.origin) return null;
    return abs.pathname;
  } catch (e) {
    return null;
  }
}
window.fetch = function (input, init) {
  try {
    var method = (init && init.method) || (input && input.method) || "GET";
    if (String(method).toUpperCase() === "GET") {
      var key = keyOf(input);
      var html = key && pages[key];
      if (typeof html === "string") {
        return Promise.resolve(new Response(html, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" }
        }));
      }
    }
  } catch (e) {}
  return original.apply(window, arguments);
};
function load() {
  if (loading || loaded || slowConnection()) return;
  loading = true;
  original(base + "/static/pages.json", { credentials: "same-origin" })
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then(function (data) {
      var count = 0;
      for (var key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          pages[key] = data[key];
          count++;
        }
      }
      if (count === 0) throw new Error("empty page cache");
      loaded = true;
      loading = false;
      window.__notePrefetchDisabled = true;
      if (typeof window.__abortNotePrefetch === "function") window.__abortNotePrefetch();
    })
    .catch(function () {
      loading = false;
    });
}
function start() {
  setTimeout(load, 400);
}
if (window.document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start);
} else {
  start();
}
document.addEventListener("nav", function () {
  if (!loaded) setTimeout(load, 600);
});
})();`;

export function UIFixes(_opts) {
  const Component = () => null;
  Component.displayName = "UIFixes";
  Component.afterDOMLoaded = [
    tocStateScript,
    explorerScrollScript,
    linkPrefetchScript,
    pageCacheScript,
  ];
  return Component;
}

export default UIFixes;
