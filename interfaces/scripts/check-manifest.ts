/**
 * Checks that the files in `manifest/` are what `generate-manifest.ts` would
 * write now.
 *
 * The generator gives its files as a value, so they are compared here in
 * memory, byte for byte, and nothing is written. It runs in CI before
 * anything is built, on the files as they were committed. It was in the
 * build, after `generate` had written the files, where it could find
 * nothing: a manifest planted out of date was green there. The folder is
 * held to the generator both ways: a file the generator no longer writes,
 * left in `manifest/`, is named, and so is a generator that gives nothing.
 *
 * Run with: bun run check:manifest, as the job "Lint and types" does.
 */

import { readdirSync } from "node:fs"
import { join } from "node:path"
import { files, ROOT } from "./generate-manifest"
import { outOfDate } from "./on-disk"

/** Written by hand, and held by `check-manifest-schema.ts`. */
const BY_HAND = ["manifest/manifest.schema.json"]

const generated = files()
const findings = outOfDate(ROOT, generated)
// The files in the folder are the count from elsewhere: each is the
// generator's or written by hand, and the generator gives at least one. A
// generator that gave nothing compared nothing and was green.
const onDisk = readdirSync(join(ROOT, "manifest"))
  .map((name) => `manifest/${name}`)
  .filter((path) => !BY_HAND.includes(path))
if (Object.keys(generated).length === 0)
  findings.push("the generator gives no file")
for (const path of onDisk)
  if (!(path in generated))
    findings.push(
      `${path} is in the folder, and the generator does not write it`,
    )

if (findings.length > 0) {
  console.error("✗ The manifest is not what the generator writes:\n")
  console.error(findings.map((f) => `  - ${f}`).join("\n"))
  console.error("\nRun bun scripts/generate-manifest.ts and commit the files.")
  process.exit(1)
}
console.log(
  `✓ The manifest: ${Object.keys(generated).length} files are what the generator writes.`,
)
