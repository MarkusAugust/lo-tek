/**
 * Checks that the files in `manifest/` are what `generate-manifest.ts` would
 * write now.
 *
 * The generator gives its files as a value, so they are compared here in
 * memory, byte for byte, and nothing is written. It runs in CI before
 * anything is built, on the files as they were committed. It was in the
 * build, after `generate` had written the files, where it could find
 * nothing: a manifest planted out of date was green there.
 *
 * Run with: bun run check:manifest, as the job "Lint and types" does.
 */

import { files, ROOT } from "./generate-manifest"
import { outOfDate } from "./on-disk"

const generated = files()
const findings = outOfDate(ROOT, generated)

if (findings.length > 0) {
  console.error("✗ The manifest is not what the generator writes:\n")
  console.error(findings.map((f) => `  - ${f}`).join("\n"))
  console.error("\nRun bun scripts/generate-manifest.ts and commit the files.")
  process.exit(1)
}
console.log(
  `✓ The manifest: ${Object.keys(generated).length} files are what the generator writes.`,
)
