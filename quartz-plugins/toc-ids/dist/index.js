// TocIds — local Quartz transformer plugin.
//
// Problem: the stock @quartz-community/table-of-contents transformer derives TOC
// anchors in the markdown stage, with its own github-slugger instance run over the
// headings it keeps (depth <= maxDepth). rehype-slug then assigns ids in the HTML
// stage with a separate github-slugger instance run over *every* heading (h1-h6).
// Two consequences:
//
//   1. Duplicate suffixes disagree. If a note has "Example" as an h2/h3 and also as
//      nested h4s, the page id for the later section heading can be #example-4 while
//      the TOC link says #example-1 — the link jumps to the wrong heading.
//   2. Emoji / variation-selector headings can slugify differently in the two
//      pipelines, so the TOC anchor may not exist at all.
//
// The stock transformer is also off by one on minEntries: it keeps a TOC only when
// `entries > minEntries`, so with the default minEntries of 1 a note with exactly one
// qualifying heading gets no TOC at all.
//
// Fix: re-derive file.data.toc from the rendered hast tree, where every heading
// already carries the authoritative id assigned by rehype-slug. TOC hrefs are then
// exactly heading ids, identical to what the section-search index uses.
//
// Ordering: this plugin runs as an htmlPlugin at transformer order 55 — after
// github-flavored-markdown (40, rehype-slug) and after the stock TOC transformer
// (50) whose output it replaces.
export const DEFAULT_MAX_DEPTH = 3;
export const DEFAULT_MIN_ENTRIES = 1;
const HEADING_TAG = /^h([1-6])$/;
/** Plain text of a hast node, mirroring mdast-util-to-string for headings. */
export function hastText(node) {
    if (node == null)
        return "";
    if (node.type === "text")
        return node.value ?? "";
    if (Array.isArray(node.children))
        return node.children.map(hastText).join("");
    return "";
}
/**
 * Collect one entry per rendered heading whose id rehype-slug assigned.
 * Headings without an id string are skipped: no id means no anchor to link to.
 */
export function collectEntries(tree, maxDepth = DEFAULT_MAX_DEPTH) {
    const entries = [];
    const walk = (node) => {
        if (node == null)
            return;
        if (node.type === "element") {
            const match = HEADING_TAG.exec(String(node.tagName ?? ""));
            if (match) {
                const id = node.properties?.id;
                const text = hastText(node).replace(/\s+/g, " ").trim();
                const depth = parseInt(match[1], 10);
                if (depth <= maxDepth &&
                    typeof id === "string" &&
                    id.length > 0 &&
                    text.length > 0) {
                    entries.push({ depth, text, slug: id });
                }
            }
        }
        if (Array.isArray(node.children))
            node.children.forEach(walk);
    };
    walk(tree);
    return entries;
}
/** The stock TOC indents from the shallowest heading that it kept. */
export function normaliseDepths(entries) {
    if (entries.length === 0)
        return [];
    let highest = Infinity;
    for (const entry of entries)
        highest = Math.min(highest, entry.depth);
    return entries.map((entry) => ({ ...entry, depth: entry.depth - highest }));
}
export function shouldShowToc(entries, minEntries) {
    return entries.length >= Math.max(1, minEntries);
}
export default function TocIdsTransformer(opts) {
    const maxDepth = opts?.maxDepth ?? DEFAULT_MAX_DEPTH;
    const minEntries = opts?.minEntries ?? DEFAULT_MIN_ENTRIES;
    const showByDefault = opts?.showByDefault ?? true;
    return {
        name: "TocIds",
        htmlPlugins() {
            return [
                () => (tree, file) => {
                    if (!file?.data)
                        return;
                    const frontmatter = file.data.frontmatter ?? {};
                    const enabled = frontmatter.enableToc ?? showByDefault;
                    if (!enabled) {
                        delete file.data.toc;
                        return;
                    }
                    const entries = collectEntries(tree, maxDepth);
                    if (shouldShowToc(entries, minEntries)) {
                        file.data.toc = normaliseDepths(entries);
                    }
                    else {
                        // A stale stock TOC must not survive when it has too few entries.
                        delete file.data.toc;
                    }
                },
            ];
        },
    };
}
