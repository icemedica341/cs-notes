// Unit tests for the toc-ids transformer helpers.
// The regression these guard: the stock TOC transformer slugs headings with its own
// github-slugger instance over headings <= maxDepth, while rehype-slug ids every
// heading h1-h6. Duplicate suffixes therefore disagreed and TOC links jumped to the
// wrong heading. Re-deriving from rendered ids removes that class of failure.
import test, { describe } from "node:test";
import assert from "node:assert";
import {
  DEFAULT_MAX_DEPTH,
  collectEntries,
  hastText,
  normaliseDepths,
  shouldShowToc,
} from "./index.js";

const text = (value: string) => ({ type: "text", value });
const heading = (tagName: string, id: string, children: any[]) => ({
  type: "element",
  tagName,
  properties: { id },
  children,
});

describe("hastText", () => {
  test("joins nested text nodes", () => {
    assert.strictEqual(
      hastText(heading("h2", "x", [text("A "), text("B")])),
      "A B",
    );
  });

  test("handles null and empty children", () => {
    assert.strictEqual(hastText(null), "");
    assert.strictEqual(hastText({ type: "element", children: [] }), "");
  });
});

describe("collectEntries", () => {
  test("collects heading ids in document order", () => {
    const tree = {
      type: "root",
      children: [
        heading("h2", "example", [text("Example")]),
        heading("h3", "example-1", [text("Example")]),
        heading("h2", "example-4", [text("Example")]),
      ],
    };
    assert.deepStrictEqual(collectEntries(tree), [
      { depth: 2, text: "Example", slug: "example" },
      { depth: 3, text: "Example", slug: "example-1" },
      { depth: 2, text: "Example", slug: "example-4" },
    ]);
  });

  test("keeps the duplicate suffixes that rehype-slug assigned", () => {
    const tree = {
      type: "root",
      children: [
        heading("h4", "example-1", [text("Example")]),
        heading("h4", "example-2", [text("Example")]),
        heading("h3", "example-4", [text("Example")]),
      ],
    };
    const slugs = collectEntries(tree, 6).map((entry) => entry.slug);
    // The h3 keeps #example-4, which is exactly the anchor the page actually has.
    assert.deepStrictEqual(slugs, ["example-1", "example-2", "example-4"]);
  });

  test("respects maxDepth", () => {
    const tree = {
      type: "root",
      children: [
        heading("h2", "a", [text("A")]),
        heading("h4", "b", [text("B")]),
      ],
    };
    assert.deepStrictEqual(
      collectEntries(tree, DEFAULT_MAX_DEPTH).map((entry) => entry.slug),
      ["a"],
    );
  });

  test("skips headings without an id or text", () => {
    const tree = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "h2",
          properties: {},
          children: [text("No id")],
        },
        heading("h2", "", [text("Empty id")]),
        heading("h2", "empty-text", []),
      ],
    };
    assert.deepStrictEqual(collectEntries(tree), []);
  });

  test("ignores non-heading elements", () => {
    const tree = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "p",
          properties: { id: "p" },
          children: [text("x")],
        },
      ],
    };
    assert.deepStrictEqual(collectEntries(tree), []);
  });
});

describe("normaliseDepths", () => {
  test("indents from the shallowest heading kept", () => {
    const entries = [
      { depth: 2, text: "A", slug: "a" },
      { depth: 3, text: "B", slug: "b" },
      { depth: 2, text: "C", slug: "c" },
    ];
    assert.deepStrictEqual(
      normaliseDepths(entries).map((entry) => entry.depth),
      [0, 1, 0],
    );
  });

  test("empty input stays empty", () => {
    assert.deepStrictEqual(normaliseDepths([]), []);
  });
});

describe("shouldShowToc", () => {
  test("a single heading gets a one-entry TOC (stock off-by-one fix)", () => {
    assert.strictEqual(
      shouldShowToc([{ depth: 2, text: "Only", slug: "only" }], 1),
      true,
    );
  });

  test("no headings means no TOC", () => {
    assert.strictEqual(shouldShowToc([], 1), false);
  });

  test("honours a higher minEntries", () => {
    const one = [{ depth: 2, text: "Only", slug: "only" }];
    assert.strictEqual(shouldShowToc(one, 2), false);
  });
});
