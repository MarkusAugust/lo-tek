/**
 * Checks that every link inside the site leads to a page, and that a link with
 * an anchor leads to something on it.
 *
 * Reads the built site and not the sources, since an address is put together
 * by the sidebar, the components and Markdown alike. A redirect in
 * `_redirects` counts as a page: the old address is one a released package or
 * someone else's page may have.
 *
 * Run with: bun run test:docs (build first)
 */

import { existsSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const DIST = fileURLToPath(new URL("../dist/", import.meta.url))
const ORIGIN = "https://site.invalid"

const decode = (text: string) =>
  text
    .replaceAll("&#38;", "&")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')

const redirects = new Set(
  existsSync(join(DIST, "_redirects"))
    ? readFileSync(join(DIST, "_redirects"), "utf8")
        .split("\n")
        .map((line) => line.trim().split(/\s+/)[0])
        .filter((from) => from?.startsWith("/"))
    : [],
)

/** The file an address is served from, or nothing. */
function fileOf(path: string): string | undefined {
  const at = join(DIST, path)
  for (const file of [at, join(at, "index.html"), `${at}.html`])
    if (existsSync(file) && statSync(file).isFile()) return file
  return undefined
}

const idsOf = new Map<string, Set<string>>()
function ids(file: string): Set<string> {
  const known = idsOf.get(file)
  if (known) return known
  const found = new Set(
    [...readFileSync(file, "utf8").matchAll(/\sid="([^"]*)"/g)].map((m) =>
      decode(m[1]),
    ),
  )
  idsOf.set(file, found)
  return found
}

const findings = new Set<string>()
let links = 0
let anchors = 0
for (const name of new Bun.Glob("**/*.html").scanSync(DIST)) {
  // A demo is a page in an app of its own, and its links go to that app.
  if (name.startsWith("demo/")) continue
  const page = `/${name.replace(/index\.html$/, "")}`
  const html = readFileSync(join(DIST, name), "utf8")
    // Markup in a preview is an example, and its addresses are made up.
    .replace(/<template[\s\S]*?<\/template>/g, "")
  for (const [, href] of html.matchAll(/<a\s(?:[^>]*?\s)?href="([^"]*)"/g)) {
    const url = URL.parse(decode(href), ORIGIN + page)
    if (!url || url.origin !== ORIGIN) continue
    links += 1
    const path = decodeURIComponent(url.pathname)
    const file = fileOf(path)
    if (!file) {
      if (!redirects.has(path) && !redirects.has(path.replace(/\/$/, "")))
        findings.add(`${page} links to ${path}, which is no page`)
      continue
    }
    const anchor = decodeURIComponent(url.hash.slice(1))
    if (!anchor || anchor.startsWith(":~:") || !file.endsWith(".html")) continue
    anchors += 1
    if (!ids(file).has(anchor))
      findings.add(
        `${page} links to ${path}#${anchor}, which is not on the page`,
      )
  }
}

for (const finding of findings) console.error(`  - ${finding}`)
if (findings.size > 0 || links === 0 || anchors === 0) {
  console.error(
    `\n${findings.size} links lead nowhere, of ${links} read, ${anchors} with an anchor.`,
  )
  process.exit(1)
}
console.log(
  `${links} links inside the site lead to a page, and ${anchors} of them to a place on it.`,
)
