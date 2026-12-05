/**
 * Writes `dist/lotek.js`, every web component in one minified file, with what
 * `dist/register.js` exports.
 *
 * A page without a build step loaded `dist/register.js`, and the browser then
 * fetched one module per component and everything they share, with the
 * comments in: 28 requests and 126 kB compressed, where this is one and 28
 * kB. With a build step it makes no difference, and the entry point is
 * `@lo-tek/interfaces/register`.
 *
 * It is built from the source and not from `dist/register.js`, so its map
 * points at the TypeScript. `check-rendered.ts` registers the components from
 * it in a browser.
 *
 * Run with: bun scripts/build-js.ts, after `tsc -b`, or as part of `bun run
 * build`.
 */
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"

const PACKAGE = fileURLToPath(new URL("../", import.meta.url))
const { version } = await Bun.file(join(PACKAGE, "package.json")).json()

const built = await Bun.build({
  entrypoints: [join(PACKAGE, "src", "register.ts")],
  outdir: join(PACKAGE, "dist"),
  naming: "lotek.js",
  target: "browser",
  format: "esm",
  minify: true,
  sourcemap: "linked",
  banner: `/*! LO-TEK ${version}, https://lo-tek.sobernetics.no */`,
})
const file = built.outputs.find((o) => o.kind === "entry-point")
if (!built.success || !file) {
  console.error("✗ build-js: the components could not be put in one file.")
  for (const log of built.logs) console.error(String(log))
  process.exit(1)
}

// The sources are in the package, beside the map, as for the other modules.
const mapPath = join(PACKAGE, "dist", "lotek.js.map")
const { sourcesContent: _, ...map } = await Bun.file(mapPath).json()
await Bun.write(mapPath, JSON.stringify(map))

const code = Buffer.from(await file.arrayBuffer())
const kb = (bytes: number) => Math.round(bytes / 1000)
console.log(
  `lotek.js: the web components in one file, ${kb(code.length)} kB ` +
    `(${kb(gzipSync(code).length)} kB with gzip).`,
)
