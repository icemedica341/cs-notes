# CS Notes

Computer science notes — math, hardware, and software — built as a static site with [Quartz](https://quartz.jzhao.xyz/).

**Site:** https://icemedica341.github.io/cs-notes/

> [!WARNING]
> This project is paused. I stopped writing new notes because maintaining them cost more study time than they gave back. They stay published as a snapshot of how I actually learned CS.
>
> These are my personal study notes, my understanding at the time, not a textbook. Some of it has mistakes; use at your own discretion. Many of these notes were written with AI assistance from my own understanding, and some I wrote fully by hand.

## Quick start

```sh
npm ci
npm run install-plugins
npx quartz build --serve
```

`install-plugins` links local `quartz-plugins/` into the build (also runs automatically as `prebuild`).

Run the test suite with `npm test`.

## Structure

| Path                                   | What                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| `content/`                             | Markdown source (173 files: 172 notes + the home page)                          |
| `quartz.config.yaml`                   | Site config (title, baseUrl, theme, plugin list, layout slots)                  |
| `quartz/`                              | Quartz SSG core (bootstrap CLI, layouts, components)                            |
| `quartz-plugins/explorer-loop6/`       | Explorer behaviour: expand/collapse all, A-Z/Z-A sort, locate+centre the note   |
| `quartz-plugins/section-search-index/` | Search index of headings (a navigator, not a full-text search)                  |
| `quartz-plugins/toc-ids/`              | Re-derives the TOC from rendered heading ids so every TOC link is a real anchor |
| `quartz-plugins/ui-fixes/`             | Persists TOC collapse, keeps locate off the page scroll, prefetches note links  |
| `public/`                              | Build output (gitignored, deployed via GitHub Actions)                          |
| `quartz.ts` / `quartz.config.yaml`     | Build entry points                                                              |

## Build

```sh
npm run build   # npx quartz build + scripts/build-page-cache.mjs
```

`npm run build` also packs every rendered page into `public/static/pages.json` (~0.6 MB gzipped). The client loads it once so SPA navigations are served from memory instead of fetching each note from GitHub Pages (a cold page fetch is a 360-560ms cache MISS). `npx quartz build --serve` skips the bundle and falls back to network navigation.

Output goes to `public/` — auto-deployed via GitHub Actions on push to `main` (`npm ci` → `npm run install-plugins` → `npm run build`).

173 source files emit 202 HTML pages: 197 sitemap URLs (172 notes + home + 23 section indexes + tags index), the 404 page, and 4 alias-redirect stubs.

## License

The notes and site content are provided for reference.
