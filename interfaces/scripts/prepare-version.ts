/**
 * Sets the version to be published in every file that carries it. It only
 * writes the files, and publishes nothing.
 *
 * A release is three things that must agree: the number in `package.json`,
 * the heading in `CHANGELOG.md`, and the tag in git. Set by hand, it is easy
 * to tag `v0.3.0` on a commit that still says `0.2.0`. The check in
 * `publish.yml` then stops the run, but only after the tag has been pushed,
 * and a pushed tag has to be removed again.
 *
 * Before it writes anything it runs the accessibility contracts in Safari
 * (`check-accessibility-safari.ts`), which CI cannot run, on the commit as it
 * is: the working tree must be clean, and the package is built first.
 * Before that, on every path, it checks the parameters of `Lt` in the
 * source against the ones released (`check-option-order.ts`), and at the
 * end it freezes them as this version releases them.
 *
 * The promise of the last release is held the same way, on every side
 * (`check-promise.ts` for TypeScript, `./gradlew test` for Kotlin and Java,
 * `cargo test` for the command line), before anything is written, and an
 * accepted break that no side matched stops it. At the end the record in
 * `released/` is written again from the code being released, by each side,
 * and must pass its own check: a generator that writes a consumer the
 * release itself does not satisfy has a fault.
 *
 * Run with: bun run prepare-version <next version>
 *       or: bun run prepare-version <next version> --without-safari "<why>"
 *
 * `--only-typescript "<why>"` leaves out the Kotlin, Java and command line
 * sides of the promise, for a trial release in a copy where they cannot run.
 * It says so loudly, and a real release does not use it.
 */

import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import {
  checkOptionOrder,
  RELEASED_OPTION_ORDER,
  recordFile,
  report,
} from "./check-option-order.js"
import { englishDate } from "./english-date.js"
import { files as manifestFiles } from "./generate-manifest.js"
import { parseAccepted, unmatchedAnywhere } from "./promise.js"
import {
  checkPromise,
  pathsFrom,
  report as promiseReport,
  writeRecord,
} from "./promise-record.js"
import { hasHeading, isHigher, isVersion } from "./version.js"

const packageDir = fileURLToPath(new URL("../", import.meta.url))
const monorepoRoot = fileURLToPath(new URL("../../", import.meta.url))
const manifestPath = join(packageDir, "package.json")
const changelogPath = join(packageDir, "CHANGELOG.md")

const UNRELEASED = "## Unreleased"

function stop(message: string): never {
  console.error(message)
  process.exit(1)
}

const newVersion = process.argv[2]

/*
 * The way past the Safari check, for when it cannot run: a Safari update
 * that breaks the check must not hold back a release for a security
 * advisory. It takes a reason, and says loudly that the check was skipped.
 */
const without = process.argv.indexOf("--without-safari")
const withoutSafari =
  without === -1 ? undefined : (process.argv[without + 1] ?? "").trim()
if (withoutSafari === "")
  stop(
    '--without-safari takes the reason: --without-safari "Safari 28 breaks the recorder"',
  )
const only = process.argv.indexOf("--only-typescript")
const onlyTypescript =
  only === -1 ? undefined : (process.argv[only + 1] ?? "").trim()
if (onlyTypescript === "")
  stop(
    '--only-typescript takes the reason: --only-typescript "a trial release in a copy"',
  )

if (!newVersion) {
  stop(
    "Missing version number. Use: bun run prepare-version 0.4.0, or 1.0.0-rc.1 for a release candidate",
  )
}

if (!isVersion(newVersion)) {
  stop(
    `"${newVersion}" is not a version number of the form 0.3.0, or 1.0.0-rc.1 for a release candidate.`,
  )
}

const manifest = await Bun.file(manifestPath).text()
const changelog = await Bun.file(changelogPath).text()

const { name: packageName, version: current } = JSON.parse(manifest) as {
  name: string
  version: string
}

if (!isHigher(newVersion, current)) {
  stop(`The version must be higher than ${current}, and ${newVersion} is not.`)
}

if (hasHeading(changelog, newVersion)) {
  stop(`The changelog already has a heading for ${newVersion}.`)
}

const start = changelog.indexOf(UNRELEASED)

if (start === -1) {
  stop(`Found no "${UNRELEASED}" in the changelog.`)
}

// What stands between "Unreleased" and the next version heading is what is
// being released. If it is empty, there is nothing to release, and an empty
// heading in the changelog is worse than no release.
const rest = changelog.slice(start + UNRELEASED.length)
const next = rest.search(/\n## \d/)
const content = (next === -1 ? rest : rest.slice(0, next)).trim()

if (content === "") {
  stop(
    '"Unreleased" is empty, so there is nothing to release. Write down what has changed first.',
  )
}

// The date is read in local time, not UTC. `toISOString` gave the day before
// when the version was set after midnight Norwegian time, and the changelog
// should carry the day the person releasing actually had.
const now = new Date()
const date = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, "0"),
  String(now.getDate()).padStart(2, "0"),
].join("-")

// `web-types.json` carries the version too. The file is generated by
// generate-vocabulary.ts, and the build requires the file on disk to be
// byte for byte what the generator would write, so the version is written
// here rather than every release having to remember to run the generator.
// The check comes before the first write: when it stopped afterwards, the
// changelog, the manifest and bun.lock already carried the new number, and
// the next attempt refused because the version was taken.
const webTypesPath = join(monorepoRoot, "interfaces", "web-types.json")
let webTypes = ""
try {
  webTypes = readFileSync(webTypesPath, "utf8")
} catch {
  stop(
    "Found no web-types.json. Run bun --filter @lo-tek/interfaces vocabulary first.",
  )
}
const webTypesBefore = `"version": "${current}"`
if (!webTypes.includes(webTypesBefore)) {
  stop(
    `Found no version ${current} in web-types.json. Run bun --filter @lo-tek/interfaces vocabulary first.`,
  )
}

/*
 * The badge on the last slide of the presentation carries the version and
 * the day it came out.
 *
 * It said "LO-TEK 0.15.0 · 26 September 2026" while the package was at
 * 0.19.0, four versions behind, and nothing updated it. The presentation has
 * no build step, so it cannot fetch the value itself the way the
 * documentation now does; it has to be written, and `check-version.ts` fails
 * if it drifts again.
 *
 * The reading and the check stand here, with the other prechecks, for the
 * same reason as web-types above: when it stopped after the writes, the
 * changelog, the manifest and bun.lock already carried the new number, and
 * the next attempt refused because the version was taken.
 *
 * The data set in the dependency graph is left alone. It was checked on a
 * date of its own, and a number that was checked should not be set by a
 * script that has checked nothing.
 */
const deckPath = join(
  monorepoRoot,
  "presentation/design-system-architecture.html",
)
let deck = ""
try {
  deck = readFileSync(deckPath, "utf8")
} catch {
  stop(`Found no ${deckPath}. Has the presentation moved?`)
}

const badge = /(Design system architecture · LO-TEK )[^<·]+ · [^<·]+/
if (!badge.test(deck)) {
  stop(
    `Found no version badge in ${deckPath}. Is it still there, with the same name?`,
  )
}

/*
 * The Kotlin package has the same version, and is built from the npm package
 * with that number. If it lags behind, the Maven Central release fetches the
 * previous version from npm, and `check-version.ts` fails. The check comes
 * before the first write, as for web-types above.
 */
const kotlinPath = join(monorepoRoot, "kotlin/gradle.properties")
const kotlin = readFileSync(kotlinPath, "utf8")
const kotlinBefore = `\nversion=${current}\n`
if (!kotlin.includes(kotlinBefore)) {
  stop(`Found no version=${current} in ${kotlinPath}.`)
}

/*
 * `bun.lock` also carries the version of every workspace, and it is left
 * behind on the previous number. Tested with bun 1.3.14: this does not stop
 * `--frozen-lockfile`, which only compares how dependencies are resolved.
 * Publishing goes through either way.
 *
 * It is written anyway, because a lockfile that states the wrong version
 * misleads whoever reads it, and the gap only grows with every release.
 *
 * The value has to be set by hand. Neither `bun install`, `--lockfile-only`
 * nor `--force` updates it when only the version has changed. Only a full
 * regeneration does, and deleting the lockfile in a release would touch
 * resolutions that have nothing to do with it.
 *
 * The format check stands here, before the first write, like the others. It
 * used to come after the changelog and `package.json` had been written, and a
 * new version of Bun that writes the lockfile differently would then have
 * stopped the script with those two files already changed, and the next
 * attempt would have refused because `package.json` said the version was
 * taken.
 */
const lockPath = join(monorepoRoot, "bun.lock")
const lock = await Bun.file(lockPath).text()
const lockPattern = new RegExp(
  `("name":\\s*"${packageName}",\\s*\n\\s*"version":\\s*")[^"]+(")`,
)

if (!lockPattern.test(lock)) {
  stop(
    `Found no version of ${packageName} in bun.lock. Check the format before releasing.`,
  )
}

/*
 * The parameters of `Lt` against the ones released. The build runs the same
 * check, but `--without-safari` skips the build, and the record written at
 * the end freezes what this version releases: a reordering that got past
 * here would be released, and then held to by every later version. So the
 * check stands here, on every path, before anything is written. The
 * manifest is made in memory from the source, as `generate-manifest.ts`
 * writes it below, since the one on disk is only up to date after a build.
 */
const order = checkOptionOrder(
  RELEASED_OPTION_ORDER,
  JSON.parse(manifestFiles()["manifest/manifest.json"]),
)
console.log(order.summary)
if (order.faults.length > 0)
  stop(`\n✗ ${report(order.faults)}\n\nNothing has been written.`)

// The last check before anything is written: a version is not prepared
// while a known security advisory stands against a dependency.
const advisories = Bun.spawnSync(
  ["bun", join(monorepoRoot, "scripts", "check-advisories.ts")],
  { stdio: ["inherit", "inherit", "inherit"] },
)
if (advisories.exitCode !== 0) {
  stop("Open security advisories, see above. Nothing has been written.")
}

/*
 * The accessibility contracts in Safari, the last check before anything is
 * written. CI runs them in Chromium and Firefox through AT-SPI on every
 * change; Safari only runs on a Mac, and this is the Mac that releases. The
 * check runs on the commit as it is, so the tree must be clean, and on the
 * package built from it, so the build runs first and must leave the tree
 * clean too.
 */
// A git that fails says nothing on stdout, which would read as a clean tree.
const git = (...args: string[]) => {
  const run = Bun.spawnSync(["git", ...args], { cwd: monorepoRoot })
  if (run.exitCode !== 0)
    stop(`git ${args.join(" ")} failed: ${run.stderr.toString().trim()}`)
  return run.stdout.toString().trim()
}
if (withoutSafari !== undefined) {
  console.warn(
    `\n!!! The Safari check is SKIPPED: ${withoutSafari}\n!!! Say so in the release pull request.\n`,
  )
} else {
  if (process.platform !== "darwin")
    stop(
      'The Safari check needs a Mac. Release from one, or pass --without-safari "<why>". Nothing has been written.',
    )
  if (git("status", "--porcelain") !== "")
    stop(
      "The working tree has changes, and the Safari check must run on the commit. Commit or stash them first. Nothing has been written.",
    )
  const head = git("rev-parse", "--short", "HEAD")
  console.log(`Building the package on ${head} for the Safari check`)
  const build = Bun.spawnSync(["bun", "run", "build"], {
    cwd: packageDir,
    stdio: ["inherit", "inherit", "inherit"],
  })
  if (build.exitCode !== 0)
    stop("The build failed, see above. Nothing has been written.")
  if (git("status", "--porcelain") !== "")
    stop(
      "The build changed files in the tree: the generated files on this commit are not up to date. Nothing has been written.",
    )
  const safari = Bun.spawnSync(
    ["bun", join(packageDir, "scripts", "check-accessibility-safari.ts")],
    { stdio: ["inherit", "inherit", "inherit"] },
  )
  if (safari.exitCode !== 0)
    stop(
      `The Safari check is red on ${head}, see above. Nothing has been written.`,
    )
  console.log(`✓ The Safari check is green on ${head}.`)
}

/*
 * The promise of the last release, on every side, the last check before
 * anything is written. It reads the built package, so the build runs here
 * when the Safari check did not run it.
 */
const promise = pathsFrom(monorepoRoot)
const run = (what: string, command: string[], cwd: string) => {
  console.log(`\n${what}: ${command.join(" ")} (in ${cwd})`)
  const result = Bun.spawnSync(command, {
    cwd,
    env: { ...process.env },
    stdio: ["inherit", "inherit", "inherit"],
  })
  return result.exitCode === 0
}
if (
  withoutSafari !== undefined &&
  !run("Building the package", ["bun", "run", "build"], packageDir)
)
  stop("The build failed, see above. Nothing has been written.")
await holdToPromise("before anything is written")

await Bun.write(
  changelogPath,
  changelog.replace(UNRELEASED, `${UNRELEASED}\n\n## ${newVersion} (${date})`),
)
await Bun.write(
  manifestPath,
  manifest.replace(`"version": "${current}"`, `"version": "${newVersion}"`),
)

await Bun.write(lockPath, lock.replace(lockPattern, `$1${newVersion}$2`))

writeFileSync(
  kotlinPath,
  kotlin.replace(kotlinBefore, `\nversion=${newVersion}\n`),
)

writeFileSync(
  webTypesPath,
  webTypes.replace(webTypesBefore, `"version": "${newVersion}"`),
)

const inEnglish = englishDate(date)

writeFileSync(deckPath, deck.replace(badge, `$1${newVersion} · ${inEnglish}`))
console.log(`The presentation badge now says ${newVersion}, ${inEnglish}.`)

/*
 * `agent/*.md` and `manifest/*.json` carry the version, and the generators
 * read it from `package.json`, which now has the new number. Without this
 * step it was `build` in CI that wrote them, and "Generated files are
 * up to date" stopped on the files that still had the previous version, so
 * every release needed one more commit.
 *
 * This runs last, after every write a precheck can stop. If a generator
 * fails, the version is already set, and the message says what to run by
 * hand.
 */
for (const generator of ["generate-agent.ts", "generate-manifest.ts"]) {
  const result = Bun.spawnSync(["bun", join("scripts", generator)], {
    cwd: packageDir,
    stdio: ["inherit", "inherit", "inherit"],
  })
  if (result.exitCode !== 0) {
    stop(
      `${generator} failed. The version is already set to ${newVersion}. Run bun --filter @lo-tek/interfaces generate and see what stops.`,
    )
  }
}

/*
 * The parameters of `Lt` are frozen as this version releases them, so a new
 * option in the next version can only come after them, and optional
 * (`check-option-order.ts`). They are the ones checked before anything was
 * written, from the same source as the manifest just written, so they keep
 * every parameter released before.
 */
const recordPath = join(packageDir, "scripts", "released-option-order.json")
writeFileSync(recordPath, recordFile(order.current))
const formatted = Bun.spawnSync(
  ["bunx", "biome", "format", "--write", recordPath],
  { cwd: monorepoRoot, stdio: ["inherit", "inherit", "inherit"] },
)
if (formatted.exitCode !== 0)
  stop(
    `Biome could not format ${recordPath}. The version is already set to ${newVersion}. Run bunx biome format --write on it.`,
  )

/*
 * The record of this release, written from its code by each side, and held
 * to that code at once. The package is built again first, since the record
 * is written from what is built, and now carries the new version.
 */
if (!run("Building the package", ["bun", "run", "build"], packageDir))
  stop(
    `The build failed, see above. The version is already set to ${newVersion}; released/ is not written.`,
  )
const recorded = await writeRecord(promise, newVersion)
console.log(
  `Wrote the TypeScript parts of released/: ${recorded.counts.reduce((n, c) => n + c.values, 0)} runtime and ${recorded.counts.reduce((n, c) => n + c.types, 0)} type exports of ${recorded.counts.length} entries named by the consumer.`,
)
if (onlyTypescript !== undefined)
  console.warn(
    `\n!!! The Kotlin, Java and command line parts of released/ are NOT written: ${onlyTypescript}\n`,
  )
else {
  if (
    !run("Packing the package for Kotlin", ["bun", "run", "pack"], packageDir)
  )
    stop("bun run pack failed, see above. released/ is only partly written.")
  if (
    !run(
      "Writing the Kotlin, Java and Gradle parts of released/",
      ["./gradlew", "writeReleased", "-Plotek.package=../interfaces"],
      join(monorepoRoot, "kotlin"),
    )
  )
    stop(
      "./gradlew writeReleased failed, see above. released/ is only partly written.",
    )
  if (
    !run(
      "Writing the command line part of released/",
      ["env", "LOTEK_RELEASED=write", "cargo", "test", "--test", "released"],
      join(monorepoRoot, "cli"),
    )
  )
    stop(
      "Writing released/cli.json failed, see above. released/ is only partly written.",
    )
}
await holdToPromise("the new record, against the code it was written from")

/**
 * Holds the code to `released/` on every side, and stops on a fault or on an
 * accepted break that no side matched.
 */
async function holdToPromise(when: string) {
  console.log(`\nThe promise, ${when}:`)
  const own = await checkPromise(promise)
  console.log(promiseReport(own))
  if (own.faults.length > 0)
    stop(`\n✗ The promise is broken on the TypeScript side, see above.`)
  if (!own.recorded) return
  const matched = [...own.matched]
  if (onlyTypescript !== undefined) {
    console.warn(
      `\n!!! The Kotlin, Java and command line sides of the promise are NOT checked: ${onlyTypescript}\n`,
    )
  } else {
    // What a side matched in an earlier run must not count for this one.
    const build = join(monorepoRoot, "build")
    if (existsSync(build))
      for (const file of readdirSync(build).filter(
        (f) =>
          f.startsWith("promise-matched-") && f !== "promise-matched-ts.txt",
      ))
        rmSync(join(build, file))
    if (
      !run("Packing the package for Kotlin", ["bun", "run", "pack"], packageDir)
    )
      stop("bun run pack failed, see above.")
    if (
      !run(
        "The Kotlin and Java sides of the promise",
        ["./gradlew", "test", "-Plotek.package=../interfaces"],
        join(monorepoRoot, "kotlin"),
      )
    )
      stop("\n✗ ./gradlew test failed, see above.")
    if (
      !run(
        "The command line side of the promise",
        ["cargo", "test"],
        join(monorepoRoot, "cli"),
      )
    )
      stop("\n✗ cargo test failed, see above.")
    if (existsSync(build))
      for (const file of readdirSync(build).filter(
        (f) =>
          f.startsWith("promise-matched-") && f !== "promise-matched-ts.txt",
      ))
        matched.push(
          ...readFileSync(join(build, file), "utf8")
            .split("\n")
            .filter((l) => l.trim() !== ""),
        )
  }
  const accepted = parseAccepted(
    readFileSync(join(promise.released, "accepted.json"), "utf8"),
  )
  const unmatched =
    onlyTypescript === undefined ? unmatchedAnywhere(accepted, matched) : []
  if (unmatched.length > 0)
    stop(
      `\n✗ ${unmatched.join("\n✗ ")}\n\nTake the entry out of released/accepted.json.`,
    )
}

console.log(`The version is set to ${newVersion}, dated ${date}.

To release it: every file that carries the version has been written, and
released/ describes this version, so one commit is enough. "Generated files are up to date" in the check asks git whether the
build changed anything, and would otherwise stop on the files just written.

  git checkout -b release-${newVersion}
  git add -A && git commit -m "Version ${newVersion}"
  bun run check
  git push -u origin release-${newVersion} && gh pr create --fill

Once the branch is merged, and not before:

  git checkout master && git pull
  bun run tag package`)
