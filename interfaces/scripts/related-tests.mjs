/**
 * The test files that import one of the files named, directly or through
 * other files, as vitest itself works it out. That is not all of them: see
 * `import-graph.ts` for what this graph drops. Printed as a JSON list of
 * paths from `interfaces/`. For `affected.ts`.
 *
 *   node scripts/related-tests.mjs <config> <source file>...
 *
 * Run by Node, as vitest is. No browser is started: the files are only
 * found, not run.
 *
 * Undocumented: `getRelevantTestSpecifications()` with `related` in the
 * options is what `vitest related` runs, read in vitest 4.1.12. The test of
 * `affected.ts` asks it about files whose tests are known.
 */
import { relative } from "node:path"
import { createVitest } from "vitest/node"

const [config, ...related] = process.argv.slice(2)
if (!config || related.length === 0) {
  console.error("related-tests.mjs: a config and at least one source file")
  process.exit(2)
}
const vitest = await createVitest(
  "test",
  { config, related, watch: false, run: true, passWithNoTests: true },
  {},
  {},
)
try {
  const specifications = await vitest.getRelevantTestSpecifications()
  const files = [
    ...new Set(
      specifications.map((one) => relative(process.cwd(), one.moduleId)),
    ),
  ].sort()
  console.log(JSON.stringify(files))
} finally {
  await vitest.close()
}
