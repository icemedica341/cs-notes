# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Heading-navigator search: `quartz-plugins/section-search-index` wraps the stock content index and adds one entry per rendered heading h2-h4 (`slug#anchor`), so search results jump straight to a section. Page entries keep title/slug/tags but lose body text, so search no longer behaves like ctrl+F. Index: 1,371 entries = 197 page entries + 1,174 section entries.
- `quartz-plugins/toc-ids`: local transformer (order 55, after rehype-slug and the stock TOC) that re-derives the TOC from the rendered heading ids, so every TOC href is a real anchor.
- `quartz-plugins/ui-fixes`: afterDOMLoaded scripts that persist the TOC collapsed state (`localStorage` key `tocCollapsed`) across SPA navigation, and redirect the explorer's `scrollIntoView` into the sidebar scroller instead of the page window.
- Instant note navigation: `scripts/build-page-cache.mjs` packs the rendered HTML of all 197 sitemap pages into `public/static/pages.json` (~0.6 MB gzipped, built by `npm run build`, which CI now runs). `ui-fixes` loads it once in the background and serves SPA navigations from memory, so a note click is ~60-95 ms with **zero** network requests instead of a GitHub Pages HTML fetch (measured: 360-560 ms on a cold edge-cache MISS, 150-230 ms on a HIT). The prefetch below is only the fallback for the first seconds and for slow connections where the bundle is skipped.
- Instant-ish note navigation: `ui-fixes` also warms the HTTP cache (`max-age=600`) for note links in the background — explorer links nearest the active note first, article links after, hovered links bumped to the front, 4 concurrent low-priority requests (2 on mobile), backing off on 429/503, skipped on `saveData`/2G/3G. GitHub Pages answers a cold note request in ~400-900ms from Asia, so a click that has to fetch its page cannot feel instant; a warmed request resolves in ~15ms. Prefetches are aborted the moment a link is clicked so they never compete with the real navigation.
- Tests: 21 new assertions in `quartz-plugins/toc-ids/src/index.test.ts` and `quartz-plugins/ui-fixes/ui-fixes.test.js`; `npm test` 201/201.
- Loop 6 retry surgical 2: explorer expand-all/contract-all button (F1) + folders open by default (F4, folderClickBehavior link). F2 sort + F3 locate deferred to Loop 7.
- Loop 7 surgical 2: explorer sort toggle A-Z/Z-A (F2, `explorerSortDir` localStorage persist, folders-first both ways, button next to expand/collapse) + locate+centre active link (F3, ancestors expanded, centred in the sidebar scroller, page scroll untouched, 3s flash). E2E: `quartz-plugins/explorer-loop6/sort-locate.test.js`.

### Fixed

- TOC links could jump to the wrong heading. The stock TOC transformer slugged only headings at depth <= maxDepth with its own github-slugger, while rehype-slug ids every heading h1-h6; duplicate text therefore got different suffixes (`#example-1` in the TOC vs `#example-4` on the page). The TOC now uses the ids the page actually renders; `section-search-index` anchor warnings went from 4 to 0.
- Notes with a single qualifying heading had no TOC at all (stock check is `entries > minEntries`, so the default `minEntries: 1` required two). One-entry TOCs now render (home, Thermometer Code, Multiplexer).
- Collapsing the TOC then clicking a note re-expanded it: SPA micromorph restores the server markup and nothing persisted the class. The collapsed state now survives navigation and reloads.
- The page scrolled itself down on load and bounced on every note click. The stock explorer calls `scrollIntoView` on the active link, which also scrolls the window, and `base.scss` sets `scroll-behavior: smooth`: measured 0 -> 368px about 1.2s after load and a ~460px bounce per navigation. Locate is now confined to the sidebar scroller, and `html { scroll-behavior: auto }` stops the SPA's scroll-to-top from animating.
- Explorer locate centred against `.explorer-content` (overflow:hidden) instead of the real scroller `ul.explorer-ul.overflow`; it only moved 34px and usually left the active link off screen.
- 19 dangling `[[wikilinks]]` in 5 notes rendered as 404 links (unwritten "related" notes). They stay as plain text now; four that had a real destination were pointed at it (`Bytecode`, `Virtual Machines`, `JIT Compilation`, `Duality Principle`). 476 internal links and 2,548 anchored links now resolve with 0 broken.
- Stale anchor `🧮 Boolean Algebra#📏 Fundamental Laws (Logical Form)` -> `#📏 Fundamental Laws`.
- Matrices note: display math indented as list continuation plus a stray `> >` broke the callout and swallowed the Summary heading and table (raw `\mathbf`, literal `[!Note]`).
- Two notes ended with an unclosed code fence (`Address Space by Bit Width`, `Boolean Equivalence`).
- A display-math block used `\\` without an environment (Parametric vs Argument note) and three math expressions contained U+202F (Address Space note), making KaTeX warn. Wrapped in `aligned` and replaced with `\,`; the build is warning-free.
- Folder 404s: lowercased section links in `content/index.md` (`./hardware/`, `./math/`, `./software/`); Quartz `slugifyPath` lowercases every segment so capital links 404'd on case-sensitive Pages.
- Removed `aliases: ["networking"]` self-alias on `content/networking/index.md` (stray root `public/networking.html` alongside real `public/networking/index.html`).
- Pointed `package.json` homepage/repository + `README.md` site URL at `cs-notes`; `quartz.config.yaml` baseUrl + footer already correct, no change.
- Rebuilt from deleted `public/` (gitignored build output, safe to delete); `alias-redirects` case-redirect stubs for old capital leaf URLs kept as desirable redirects.

### Proof

- `npx quartz build` EXIT 0: 173 parsed / 251 emitted, 0 KaTeX warnings, 0 `section-search-index` anchor warnings. `npm test` 201/201.
- Static audit over the 202 built pages: 0 broken internal links, 0 broken anchors, 0 missing assets, 0 literal `[!`/`$$`/`[[` in rendered text, 0 `katex-error`; TOC hrefs match the rendered heading text on every page (15 remaining mismatches are only raw-LaTeX vs rendered math in heading text).
- Playwright (local preview): load lands at scrollY 0; TOC collapse survives reload and navigation; note click keeps scrollY 0 and centres the active note in the sidebar; search result navigates to its section; explorer expand-all/sort/ locate work; dark mode and mobile drawer work; 404 returns 404.
- Live verification 2026-10-02 (Actions run 36958978106 success): `/`, `/hardware/`, `/math/`, `/software/`, leaf + `/tags/` all 200. (Full evidence was `cs-notes-404-fix.md`, folded here and removed.)

## [0.3.2] - 2026-10-02

### Changed

- Loop 4 surgical: explorer ellipsis (1-line truncate .explorer a/folder-title overflow hidden ellipsis nowrap), top spacing 6rem→2.5rem ($topSpacing), graph off + TOC prio 10, networking flatten 10 bundles flat + aliases Title-Case.
- Dark Primary 8-token already at parity (#2e261f/#26211c/#6b563d/#ab916d/#d7c0a3/#e5aa1f/#108454/rgba 229,170,31,0.15/#ffbb0033) verified 0 stock.

### Proof

- npx quartz build EXIT 0 189 parsed / 422 emitted (sitemap 190 locs, 11 networking), grep Schibsted 0, titles Title-Case, slugifyFilePath lowercase.

## [0.3.1] - 2026-10-02

### Changed

- Loop 3 surgical: explorer folders toggle in place (folder-page off); dark Primary palette port (stock 161618 removed); 69 callouts typed (blue fallback gone).
- Quartz 5 rebuild on Primary 2.10.0 @728px (Paper #f9f3ec, Inter/IBM Plex Mono, KaTeX 1.2em) — 188 notes (177 vault + 10 networking + index), sitemap absolute, deploy node22→ci→install-plugins→build→upload public.

### Fixed

- Loop 2 surgical: dual-font dedupe (Inter single href), canonical Hardware/hardware dedupe, remove dead weight legacy content 207+191, hard line breaks in callouts, Networking Title-Case.

## [0.3.0] - 2026-06-07

### Added

- Obsidian-inspired dark theme with subtle heading sizing.
- Callout support via Hugo shortcodes, including bare callouts, nesting, lists, and tables.
- Obsidian syntax transformation pipeline for Hextra compatibility.
- Closing unclosed code blocks in affected notes.

### Fixed

- Blockquotes inside callouts no longer forced to italic.
- `h2` tags no longer wrap callout `div` containers.
- Opacity override that was hiding subheading-anchor elements.
- Table and heading CSS for consistent rendering.

### Changed

- Standardized layout overrides and workflows to align with MLN project.
- Updated `.gitignore` patterns for vault metadata.

## [0.2.0] - 2026-06-05

### Added

- Miscellaneous and Random vault notes section (210 additional pages), expanding total to 387.
- RSS feed, custom 404 page, and automated broken-link detection.
- README with repository structure and quick-start guide.

### Fixed

- KaTeX math rendering: added auto-render initialization call, asset configuration for JS loading, and missing `hashlib` import.
- Converted `\( \)` / `\[ \]` delimiters to dollar-sign math for Goldmark passthrough compatibility.
- Normalized block math with blank-line separators.
- Slugified non-ASCII titles using hash-based fallback.

### Changed

- Switched from server-side to client-side KaTeX rendering for faster page loads.
- Homepage card layout: removed section cards, dynamic column counts, 4-col and 2-col responsive grids.
- Slugified folder names and section card links to fix 404 errors on non-ASCII paths.
- Renamed site to "CS Notes" and updated misc section subtitle.
- Removed vault metadata from tracking (`Keep Notes`, PNG artifacts, duplicate metadata).
- Cleaned up repository: deleted Hugo-Half-Failed-Implementation directory and 117 stale agent workflow files.

### Optimized

- Removed section cards for faster page loads.
- Added RSS feed, 404 page, and broken-link detection tooling.

## [0.1.0] - 2026-06-05

### Added

- Initial CS-Notes vault publication with Hugo static site generator and Hextra theme.
- 177 computer science study notes covering algorithms, data structures, and related topics.
- Base Hugo + Hextra site infrastructure: submodule initialization, GitHub Pages deployment configuration, and base URL setup.
- Core site navigation and content organization.
