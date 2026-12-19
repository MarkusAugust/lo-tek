/**
 * The checks of the built documentation, as many at a time as the machine
 * has room for.
 *
 * Each is a script of its own with its own server on a port the system
 * picks, its own browser and its own temporary folder, so they do not meet.
 * One after the other they took over five minutes in CI, which was half of
 * the longest job.
 *
 * Every check runs also when one has failed, and what a check wrote comes
 * in one piece when it is done. A check that is not in the list does not
 * run, so a `check-*.ts` in this folder that is missing fails the run.
 *
 * Run with: bun run test:docs (build first)
 */

import { readdirSync } from "node:fs"
import { availableParallelism } from "node:os"
import { fileURLToPath } from "node:url"
import { atOnce } from "../../interfaces/scripts/at-once"
import { holdTestSlot } from "../../interfaces/scripts/test-slot"

const HERE = fileURLToPath(new URL(".", import.meta.url))

/** The slowest first, so the last one to start is a quick one. */
const CHECKS = [
  "check-theme-appearances",
  "check-theme-glance",
  "check-accessibility",
  "check-theme-vision",
  "check-theme-scroll",
  "site",
  "check-theme-sheet",
  "check-patterns",
  "check-component-demos",
  "check-theme-palettes",
  "check-mobile",
  "check-table-width",
  "check-grid-rows",
  "check-theme-review",
  "check-theme-resting",
  "check-theme-exchange",
  "check-astro-tabs",
  "check-theme-report",
  "check-theme-refusals",
  "check-theme-goal",
  "check-theme-builder",
  "check-theme-words",
  "check-theme-page",
  "check-theme-frames",
  "check-documentation",
  "check-recipes",
  "check-glued-words",
  "check-examples",
  "check-browser-import",
  "check-built-version",
  "check-share-card",
  "check-stylesheets",
  "check-agent-channel",
  "check-schemas",
  "check-plugin-links",
  "check-markdown-pages",
  "check-links",
  "check-length",
  "check-quiet",
]

/**
 * Checks that do not read the site, and run after what they read is built: the
 * patterns' Ktor apps, which need Java and Gradle.
 */
const ELSEWHERE = ["check-pattern-apps"]

const missing = readdirSync(HERE)
  .filter((file) => /^check-.*\.ts$/.test(file))
  .map((file) => file.slice(0, -".ts".length))
  .filter((name) => !CHECKS.includes(name) && !ELSEWHERE.includes(name))
if (missing.length > 0) {
  console.error(
    `✗ ${missing.join(", ")} is in documentation/scripts and not in test-docs.ts, so it does not run.`,
  )
  process.exit(1)
}

// A check is a browser and a script that waits for it: a core and a half.
const ROOM = Math.max(1, Math.floor(availableParallelism() / 1.5))

/** Longer than any of them takes, also where each takes twice as long as here. */
const DEADLINE = 10 * 60_000

// Held here for all of them: they run at once, and are one run to the
// machine. Each check finds the slot in its environment.
await holdTestSlot("the checks of the documentation")

const failed: string[] = []
const started = performance.now()

const check = async (name: string) => {
  const at = performance.now()
  const child = Bun.spawn(["bun", `${HERE}${name}.ts`], {
    // Written out, since without `env` Bun gives the child the environment
    // this process started with, and the slot was put there afterwards.
    env: { ...process.env },
    stdout: "pipe",
    stderr: "pipe",
  })
  // A browser that quits by itself leaves the check waiting for it.
  const deadline = setTimeout(() => {
    console.error(`✗ ${name} was stopped after ${DEADLINE / 60_000} minutes.`)
    child.kill("SIGKILL")
  }, DEADLINE)
  const [out, err, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  clearTimeout(deadline)
  const seconds = ((performance.now() - at) / 1000).toFixed(1)
  if (exitCode !== 0) failed.push(name)
  console.log(
    `${exitCode === 0 ? "✓" : "✗"} ${name} (${seconds} s)\n${out}${err}`,
  )
}
await atOnce(
  ROOM,
  CHECKS.map((name) => () => check(name)),
)

const total = ((performance.now() - started) / 1000).toFixed(0)
if (failed.length > 0) {
  console.error(
    `✗ ${failed.length} of ${CHECKS.length} documentation checks failed: ${failed.join(", ")}. What each said is above.`,
  )
  process.exit(1)
}
console.log(
  `${CHECKS.length} documentation checks are green, ${ROOM} at a time, in ${total} s.`,
)
