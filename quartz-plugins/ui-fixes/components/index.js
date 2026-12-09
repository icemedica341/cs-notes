// Local Quartz behaviour plugin: fixes two client-state problems in the stock
// @quartz-community components used by cs-notes. It renders no markup; it only
// ships two afterDOMLoaded scripts.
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

export function UIFixes(_opts) {
  const Component = () => null;
  Component.displayName = "UIFixes";
  Component.afterDOMLoaded = [tocStateScript, explorerScrollScript];
  return Component;
}

export default UIFixes;
