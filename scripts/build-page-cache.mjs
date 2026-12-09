#!/usr/bin/env node
// Pack the rendered HTML of every sitemap page into one JSON bundle.
//
// Quartz's SPA fetches the target page on every click. GitHub Pages' edge cache
// for HTML only lives 600s, so a note that has not been requested recently is a
// cache MISS that round-trips to the GitHub origin: 360-560ms measured, versus
// 150-230ms on a cache HIT. The bundle lets the client serve navigations from
// memory instead: one ~0.6MB gzipped download replaces every per-note request.
//
// Keys come from public/sitemap.xml, so they are byte-identical to the paths the
// SPA fetches (same percent-encoding, same trailing slashes).
import { readFile, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const PUBLIC = "public";
const OUT = join(PUBLIC, "static", "pages.json");

export function basePathFromBaseUrl(baseUrl) {
  const afterHost = String(baseUrl).split("/").slice(1).join("/");
  return afterHost ? `/${afterHost}` : "";
}

/** Map a sitemap <loc> pathname to the emitted HTML file, or null. */
export async function fileForPath(pathname, basePath) {
  if (basePath && pathname.startsWith(basePath))
    pathname = pathname.slice(basePath.length);
  const decoded = pathname
    .split("/")
    .map((segment) => decodeURIComponent(segment))
    .join("/");
  const rel = decoded.replace(/^\//, "");
  const candidates =
    rel === "" || rel.endsWith("/")
      ? [join(PUBLIC, rel, "index.html")]
      : [
          join(PUBLIC, rel),
          join(PUBLIC, `${rel}.html`),
          join(PUBLIC, rel, "index.html"),
        ];
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {}
  }
  return null;
}

export function isRedirectStub(html) {
  return html.includes('http-equiv="refresh"');
}

async function build() {
  const cfg = YAML.parse(await readFile("quartz.config.yaml", "utf8"));
  const basePath = basePathFromBaseUrl(cfg.configuration.baseUrl);
  const sitemap = await readFile(join(PUBLIC, "sitemap.xml"), "utf8");
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => match[1],
  );

  const pages = {};
  let skipped = 0;
  for (const loc of locs) {
    const pathname = new URL(loc).pathname;
    const file = await fileForPath(pathname, basePath);
    if (!file) {
      skipped++;
      continue;
    }
    const html = await readFile(file, "utf8");
    if (isRedirectStub(html)) {
      skipped++;
      continue;
    }
    pages[pathname] = html;
  }

  await writeFile(OUT, JSON.stringify(pages));
  console.log(
    `[page-cache] ${Object.keys(pages).length} pages -> ${OUT} (${skipped} skipped, ${Math.round(
      JSON.stringify(pages).length / 1000,
    )}KB raw)`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  build().catch((err) => {
    console.error("[page-cache] failed:", err);
    process.exitCode = 1;
  });
}

export default build;
