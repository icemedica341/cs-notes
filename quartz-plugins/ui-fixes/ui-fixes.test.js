// Wiring tests for the ui-fixes behaviour plugin.
// The two client scripts are shipped as strings (they are embedded into the bundle),
// so these assert the invariants that make the fixes work rather than the DOM result;
// the browser-level evidence lives in the Playwright checks in the changelog.
import test, { describe } from "node:test";
import assert from "node:assert";
import {
  UIFixes,
  explorerScrollScript,
  linkPrefetchScript,
  pageCacheScript,
  tocStateScript,
} from "./components/index.js";

describe("plugin wiring", () => {
  test("exposes all afterDOMLoaded scripts", () => {
    const Component = UIFixes();
    assert.strictEqual(Component.displayName, "UIFixes");
    assert.deepStrictEqual(Component.afterDOMLoaded, [
      tocStateScript,
      explorerScrollScript,
      linkPrefetchScript,
      pageCacheScript,
    ]);
  });

  test("scripts are guarded against double registration", () => {
    assert.ok(tocStateScript.includes("window.__tocStateFix"));
    assert.ok(explorerScrollScript.includes("window.__explorerScrollFix"));
  });
});

describe("TOC state persistence", () => {
  test("uses a stable localStorage key", () => {
    assert.ok(tocStateScript.includes('localStorage.getItem(KEY) === "1"'));
    assert.ok(tocStateScript.includes("localStorage.setItem(KEY"));
  });

  test("toggles both the header and the content class", () => {
    assert.ok(tocStateScript.includes(".toc-header"));
    assert.ok(tocStateScript.includes(".toc-content"));
    assert.ok(tocStateScript.includes('classList.toggle("collapsed"'));
    assert.ok(tocStateScript.includes("aria-expanded"));
  });

  test("re-applies after SPA navigation and render", () => {
    assert.ok(
      tocStateScript.includes('document.addEventListener("nav", apply)'),
    );
    assert.ok(
      tocStateScript.includes('document.addEventListener("render", apply)'),
    );
  });

  test("records the state after the component's own click handler runs", () => {
    // Bubble-phase document listener fires after the header's handler, so the class
    // already reflects the new state when we persist it.
    assert.ok(tocStateScript.includes('document.addEventListener("click"'));
    assert.ok(tocStateScript.includes('closest(".toc-header")'));
  });
});

describe("explorer scroll isolation", () => {
  test("patches scrollIntoView and restores the original for other elements", () => {
    assert.ok(explorerScrollScript.includes("Element.prototype"));
    assert.ok(explorerScrollScript.includes("original.apply(this, arguments)"));
    assert.ok(explorerScrollScript.includes('closest(".explorer")'));
  });

  test("resolves the real scroll container instead of the page window", () => {
    assert.ok(explorerScrollScript.includes("getComputedStyle"));
    assert.ok(explorerScrollScript.includes("overflowY"));
    assert.ok(explorerScrollScript.includes(".explorer-ul.overflow"));
  });

  test("centres the link in the sidebar scroller", () => {
    assert.ok(explorerScrollScript.includes("container.scrollTop"));
    assert.ok(explorerScrollScript.includes("clientHeight"));
  });
});

describe("link prefetch", () => {
  test("prefetches same-origin note links with the HTTP cache", () => {
    assert.ok(linkPrefetchScript.includes("fetch(target, options)"));
    assert.ok(linkPrefetchScript.includes("response.text()"));
    assert.ok(linkPrefetchScript.includes('credentials: "same-origin"'));
  });

  test("caps concurrency and stays off metered connections", () => {
    assert.ok(linkPrefetchScript.includes("MAX_CONCURRENCY"));
    assert.ok(linkPrefetchScript.includes("slowConnection"));
    assert.ok(linkPrefetchScript.includes("saveData"));
    assert.ok(linkPrefetchScript.includes("effectiveType"));
  });

  test("aborts queued prefetches when the user clicks a link", () => {
    assert.ok(linkPrefetchScript.includes('document.addEventListener("click"'));
    assert.ok(linkPrefetchScript.includes("abortAll"));
    assert.ok(linkPrefetchScript.includes("ctrl.abort()"));
  });

  test("warms the nearest explorer links first", () => {
    assert.ok(linkPrefetchScript.includes("explorer a.active"));
    assert.ok(linkPrefetchScript.includes("activeIndex"));
    assert.ok(linkPrefetchScript.includes("Math.abs(a.idx - activeIndex)"));
  });
});

describe("page cache", () => {
  test("serves cached pages by overriding fetch for GET navigations", () => {
    assert.ok(pageCacheScript.includes("window.fetch = function"));
    assert.ok(pageCacheScript.includes("new Response(html"));
    assert.ok(pageCacheScript.includes("pages[key]"));
  });

  test("loads the generated bundle and then disables prefetch", () => {
    assert.ok(pageCacheScript.includes('"/static/pages.json"'));
    assert.ok(pageCacheScript.includes("res.json()"));
    assert.ok(pageCacheScript.includes("__notePrefetchDisabled"));
    assert.ok(pageCacheScript.includes("__abortNotePrefetch"));
  });

  test("is skipped on metered / slow connections", () => {
    assert.ok(pageCacheScript.includes("slowConnection"));
    assert.ok(pageCacheScript.includes("saveData"));
  });
});
