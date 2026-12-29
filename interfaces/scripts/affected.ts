/**
 * Runs a vitest command on the test files a change can reach, and not on the
 * rest.
 *
 *   bun scripts/affected.ts <vitest config> -- bunx vitest --config … --run …
 *
 * A pull request that touched one component ran every browser test in three
 * browsers and every model test: about 70 runner minutes, and ten minutes to
 * wait for, of which the change could reach a few files. Here the changed
 * files are sorted by a short list of rules. A source file is followed to
 * the test files that read it: by vitest's own graph, and by the paths in
 * the text of the files, which has what that graph drops (import-graph.ts).
 * A page is followed through the recipes the tests read. A file no rule knows runs every test, and so does
 * whatever the tests are run with.
 *
 * Every test runs
 * - in a pull request into `master`, on a push and in a run started by hand,
 *   so nothing reaches `master` on a part of the tests,
 * - here, unless `LOTEK_AFFECTED` names what to compare with, which
 *   `bun run check --affected` sets,
 * - and whenever something on the way fails. Never fewer tests in silence:
 *   what was chosen and why is printed first.
 */

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { readers, sourceFiles } from "./import-graph"

type Env = Record<string, string | undefined>

/** What a rule says of a file. */
type Verdict = "follow" | "recipes" | "nothing" | "everything"

/**
 * The first rule that matches a file decides. A file no rule matches runs
 * every test, so a new kind of file is safe until someone gives it a rule.
 */
const RULES: [RegExp, Verdict, string][] = [
  // A setup file in `vitest.config.ts` runs before every test file, and no
  // test imports it.
  [
    /^interfaces\/src\/testing\/address-budget\.ts$/,
    "everything",
    "a setup file that runs before every test file",
  ],
  // What vitest transforms, and so has in its graph.
  [/^interfaces\/src\/.+\.(ts|css|js|mjs)$/, "follow", "a source file"],
  // The recipes of every page are extracted into one file, and that file is
  // what the tests import, so the graph cannot say which page a test reads.
  [
    /^documentation\/(src\/content\/docs\/.+\.mdx?|generated\/recipes\.json)$/,
    "recipes",
    "a page or its recipes, which the tests read through recipe-pages.ts",
  ],
  [/^presentation\//, "nothing", "the presentation"],
  [/^documentation\//, "nothing", "the documentation, which has its own job"],
  [/^(kotlin|intellij|vscode)\//, "nothing", "has its own job"],
  [/^interfaces\/agent\/.+\.md$/, "nothing", "a generated rulebook"],
  [/^([^/]+|interfaces\/[^/]+)\.md$/, "nothing", "prose that no test reads"],
]
const RECIPES = "src/testing/recipe-pages.ts"

export type Sorted = {
  /** Source files to follow, as paths from `interfaces/`. */
  sources: string[]
  followed: string[]
  nothing: { file: string; why: string }[]
  everything: { file: string; why: string }[]
}

/** Each changed file, a path from the root of the repository, by its rule. */
export function sorted(
  changed: string[],
  exists: (file: string) => boolean,
): Sorted {
  const result: Sorted = {
    sources: [],
    followed: [],
    nothing: [],
    everything: [],
  }
  const sources = new Set<string>()
  for (const file of changed) {
    const rule = RULES.find(([pattern]) => pattern.test(file))
    if (!rule) {
      result.everything.push({ file, why: "no rule knows what reads it" })
      continue
    }
    const [, verdict, why] = rule
    if (verdict === "nothing") {
      result.nothing.push({ file, why })
    } else if (verdict === "everything") {
      result.everything.push({ file, why })
    } else if (verdict === "recipes") {
      // A page that is gone took its recipes with it, and the tests that
      // read them are still found through the same file.
      sources.add(RECIPES)
      result.followed.push(file)
    } else if (!exists(file)) {
      result.everything.push({
        file,
        why: "was removed or renamed, and no import leads to a file that is gone",
      })
    } else {
      sources.add(file.slice("interfaces/".length))
      result.followed.push(file)
    }
  }
  result.sources = [...sources]
  return result
}

/**
 * The test files to run with a config: what vitest's graph found for it,
 * and what the text of the files found. Vitest's graph drops what
 * import-graph.ts reads, and the text has no resolver, so each has what the
 * other lacks. The text does not know the configs: the model tests are those
 * of the config with `.model.` in its name, and the rest are the others'.
 */
export function joined(
  config: string,
  byGraph: string[],
  byText: string[],
): string[] {
  const model = /\.model\./.test(config)
  return [
    ...new Set([
      ...byGraph,
      ...byText.filter(
        (file) => file.endsWith(".model.browser.test.ts") === model,
      ),
    ]),
  ].sort()
}

/**
 * What the narrowed run adds to the command: the files, as vitest's file
 * filters, and `--passWithNoTests`, since a shard can be left without a
 * file when the files are few.
 */
export function narrowed(files: string[]): string[] {
  return ["--passWithNoTests", ...files]
}

export type Comparison =
  /** Compare with `from`. `merged`: HEAD is GitHub's merge of the pull request. */
  { from: string; merged: boolean } | { changed: undefined; why: string }

/** What to compare with, or why every test runs. */
export function comparison(env: Env): Comparison {
  const event = env.GITHUB_EVENT_NAME
  if (event === "pull_request") {
    if (env.GITHUB_BASE_REF === "master")
      return {
        changed: undefined,
        why: "a pull request into master runs every test",
      }
    return { from: "HEAD^1", merged: true }
  }
  if (event) return { changed: undefined, why: `a ${event} runs every test` }
  if (env.LOTEK_AFFECTED) return { from: env.LOTEK_AFFECTED, merged: false }
  return {
    changed: undefined,
    why: "LOTEK_AFFECTED names nothing to compare with. `bun run check --affected` sets it",
  }
}

if (import.meta.main) {
  const PACKAGE = join(import.meta.dir, "..")
  const ROOT = join(PACKAGE, "..")
  const split = process.argv.indexOf("--")
  const config = process.argv[2]
  const command = process.argv.slice(split + 1)
  if (split !== 3 || !config || command.length === 0) {
    console.error(
      "✗ affected.ts <vitest config> -- <the vitest command>. Got: " +
        process.argv.slice(2).join(" "),
    )
    process.exit(2)
  }
  const say = (line: string) => console.error(`affected: ${line}`)
  const run = (more: string[]): never => {
    const child = Bun.spawnSync([...command, ...more], {
      cwd: process.cwd(),
      env: { ...process.env },
      stdio: ["inherit", "inherit", "inherit"],
    })
    process.exit(child.exitCode ?? 1)
  }
  const all = (why: string): never => {
    say(`every test, since ${why}.`)
    return run([])
  }
  const git = (...args: string[]) => {
    const child = Bun.spawnSync(
      ["git", "-c", "core.quotePath=false", ...args],
      { cwd: ROOT },
    )
    return child.exitCode === 0
      ? child.stdout.toString().split("\n").filter(Boolean)
      : undefined
  }

  const compare = comparison(process.env)
  if ("why" in compare) all(compare.why)
  else {
    // Both sides of a rename, so a file that was moved counts where it was.
    let changed: string[] | undefined
    if (compare.merged)
      changed = git("diff", "--no-renames", "--name-only", compare.from, "HEAD")
    else {
      const base = git("merge-base", compare.from, "HEAD")?.[0]
      const tracked = base && git("diff", "--no-renames", "--name-only", base)
      const untracked = git("ls-files", "--others", "--exclude-standard")
      changed = tracked && untracked ? [...tracked, ...untracked] : undefined
    }
    if (!changed) all(`git could not compare with ${compare.from}`)
    else {
      const plan = sorted(changed, (file) => existsSync(join(ROOT, file)))
      say(
        `${changed.length} changed files against ${compare.from}: ${plan.followed.length} followed, ${plan.nothing.length} that no browser test reads, ${plan.everything.length} that run every test.`,
      )
      for (const { file, why } of plan.everything.slice(0, 20))
        say(`  ${file}: ${why}`)
      if (plan.everything.length > 0)
        all(`${plan.everything.length} of the changed files call for it`)
      if (plan.sources.length === 0) {
        say("no test to run: nothing that changed is read by a browser test.")
        process.exit(0)
      }
      const found = Bun.spawnSync(
        ["node", "scripts/related-tests.mjs", config, ...plan.sources],
        { cwd: PACKAGE, stderr: "inherit" },
      )
      let files: string[] | undefined
      try {
        const read: unknown =
          found.exitCode === 0 ? JSON.parse(found.stdout.toString()) : undefined
        if (Array.isArray(read) && read.every((one) => typeof one === "string"))
          files = read
      } catch {}
      if (!files) all("vitest could not say which tests read what changed")
      else if (files.some((file) => !existsSync(join(PACKAGE, file))))
        all("vitest named a test file that is not there")
      else {
        const byGraph = files.length
        files = joined(
          config,
          files,
          readers(plan.sources, sourceFiles(PACKAGE), (file) =>
            readFileSync(join(PACKAGE, file), "utf8"),
          ),
        )
        say(
          `${byGraph} test files by vitest's graph, ${files.length} with those the text of the files adds.`,
        )
      }
      if (!files) process.exit(1)
      else if (files.length === 0) {
        say(
          `no test to run with ${config}: no test file reads ${plan.sources.join(", ")}.`,
        )
        process.exit(0)
      } else {
        say(`${files.length} test files with ${config}:`)
        for (const file of files) say(`  ${file}`)
        run(narrowed(files))
      }
    }
  }
}
