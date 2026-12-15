/**
 * Holds the code to the promise of the last release, on the TypeScript side:
 * the consumer in `released/ts/` compiles, every released case writes what it
 * wrote, every released name is there, the released formats still read, and
 * `released/accepted.json` is allowed to accept what it accepts.
 *
 * Until 1.0.0 nothing held the promise at the top of `CHANGELOG.md` but the
 * order of the options of `Lt`. A renamed option, a value taken out of a
 * union, a class taken away or a default changed went out in a minor version
 * without a word. See `promise-record.ts` for what the record is and
 * `promise-consumer.ts` for why the compiler is the judge.
 *
 * Run by `bun run build`, after `tsc` and the package's own guards, since it
 * reads `dist`. Each accepted fault it matched is written to
 * `build/promise-matched-ts.txt` at the root, for `prepare-version`, which
 * fails on an accepted entry that no side matched.
 *
 * Run with: bun scripts/check-promise.ts
 *       or: bun scripts/check-promise.ts --write [<version>]   (writes the
 *           TypeScript parts of released/; prepare-version does this)
 */

import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import {
  checkPromise,
  pathsFrom,
  report,
  writeRecord,
} from "./promise-record.js"

const root = fileURLToPath(new URL("../../", import.meta.url))
const paths = pathsFrom(root)
const write = process.argv.indexOf("--write")

if (write !== -1) {
  const version =
    process.argv[write + 1] ??
    (
      (await Bun.file(join(paths.packageDir, "package.json")).json()) as {
        version: string
      }
    ).version
  const written = await writeRecord(paths, version)
  console.log(
    `Wrote the TypeScript parts of released/ for ${version}: ${Object.keys(written.files).length} files, ${written.counts.length} entries counted.`,
  )
  process.exit(0)
}

// `prepare-version` builds once more after it has set the new version, to
// write the new record from what is built. It holds the promise itself, before
// and after, so this build leaves it out, and says so. Only while the package
// already carries the version named, so the variable cannot turn the check off
// in an ordinary build.
const writing = process.env.LOTEK_PROMISE_WRITING
if (
  writing !== undefined &&
  (
    (await Bun.file(join(paths.packageDir, "package.json")).json()) as {
      version: string
    }
  ).version === writing
) {
  console.log(
    `The promise is not held in this build: prepare-version is writing the record of ${writing}, and holds it to the code right after.`,
  )
  process.exit(0)
}

const result = await checkPromise(paths)
mkdirSync(join(root, "build"), { recursive: true })
writeFileSync(
  join(root, "build/promise-matched-ts.txt"),
  result.matched.map((m) => `${m}\n`).join(""),
)
console.log(report(result))
if (result.faults.length > 0) {
  console.error(`\n✗ ${result.faults.length} broken promises, see above.`)
  process.exit(1)
}
