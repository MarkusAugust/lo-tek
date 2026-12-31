import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { comparison, joined, narrowed, sorted } from "./affected"
import { readers, sourceFiles } from "./import-graph"

const here = () => true
const sort = (changed: string[], exists: (file: string) => boolean = here) =>
  sorted(changed, exists)

describe("what a changed file means for the browser tests", () => {
  test("a source file is followed through the imports", () => {
    const plan = sort([
      "interfaces/src/components/frame/tabs/lt-tabs.ts",
      "interfaces/src/components/frame/tabs/tabs.css",
      "interfaces/src/components/frame/tabs/lt-tabs.browser.test.ts",
    ])
    expect(plan.everything).toEqual([])
    expect(plan.sources).toEqual([
      "src/components/frame/tabs/lt-tabs.ts",
      "src/components/frame/tabs/tabs.css",
      "src/components/frame/tabs/lt-tabs.browser.test.ts",
    ])
  })

  test("a page is followed through the recipes the tests read", () => {
    const plan = sort([
      "documentation/src/content/docs/components/tabs.mdx",
      "documentation/src/content/docs/patterns/theme.mdx",
      "documentation/src/content/docs/a-page.md",
      "documentation/generated/recipes.json",
    ])
    expect(plan.everything).toEqual([])
    expect(plan.sources).toEqual(["src/testing/recipe-pages.ts"])
  })

  test("what no browser test reads gives no test", () => {
    const plan = sort([
      "presentation/slides.html",
      "README.md",
      "CONTRIBUTING.md",
      "interfaces/CHANGELOG.md",
      "interfaces/agent/react.md",
      "kotlin/src/main/kotlin/no/lotek/Lt.kt",
      "intellij/build.gradle.kts",
      "vscode/src/extension.ts",
      "documentation/src/components/Pattern.astro",
      "documentation/scripts/check-length.ts",
      "documentation/astro.config.mjs",
    ])
    expect(plan.everything).toEqual([])
    expect(plan.sources).toEqual([])
    expect(plan.nothing).toHaveLength(11)
  })

  test("what the tests are run with, and what no rule knows, gives every test", () => {
    for (const file of [
      ".github/workflows/ci.yml",
      ".github/actions/prepare/action.yml",
      "interfaces/vitest.config.ts",
      "interfaces/vitest.model.config.ts",
      "interfaces/package.json",
      "interfaces/tsconfig.json",
      "interfaces/scripts/recipes.ts",
      "interfaces/scripts/extract-recipes.ts",
      "interfaces/scripts/affected.ts",
      "interfaces/scripts/firefox-launch.ts",
      "bun.lock",
      "package.json",
      "core/src/lib.rs",
      "cli/src/main.rs",
      "scripts/check.ts",
      ".node-version",
      "a-new-folder/a-file.ts",
      "interfaces/src/tokens/colours.json",
      "interfaces/src/a-new-kind.svg",
    ]) {
      const plan = sort([file, "interfaces/src/components/css/tag/tag.css"])
      expect(plan.everything.map((one) => one.file)).toEqual([file])
    }
  })

  test("a source file that is gone gives every test, since no import leads to it", () => {
    const plan = sort(
      ["interfaces/src/components/css/tag/tag.css", "interfaces/src/old.ts"],
      (file) => !file.endsWith("old.ts"),
    )
    expect(plan.everything).toEqual([
      {
        file: "interfaces/src/old.ts",
        why: "was removed or renamed, and no import leads to a file that is gone",
      },
    ])
  })

  test("every file is put somewhere, and counted once", () => {
    const changed = [
      "interfaces/src/lt.ts",
      "README.md",
      "bun.lock",
      "documentation/src/content/docs/components/field.mdx",
      "documentation/src/content/docs/components/tabs.mdx",
    ]
    const plan = sort(changed)
    expect(
      plan.followed.length + plan.nothing.length + plan.everything.length,
    ).toBe(changed.length)
  })

  test("the files the rules name exist", () => {
    const root = join(import.meta.dir, "../..")
    for (const file of [
      "interfaces/src/testing/recipe-pages.ts",
      "documentation/src/content/docs/components/tabs.mdx",
      "interfaces/scripts/extract-recipes.ts",
      "interfaces/vitest.model.config.ts",
      ".github/actions/prepare/action.yml",
    ])
      expect(existsSync(join(root, file)) ? "there" : file).toBe("there")
  })
})

describe("a setup file in the vitest config", () => {
  // A setup file runs before every test file, and no test imports it, so
  // neither the graph nor the text of the files finds what reads it.
  test("runs every test when it changes", () => {
    const config = readFileSync(
      join(import.meta.dir, "../vitest.config.ts"),
      "utf8",
    )
    const files = [
      ...(config.match(/setupFiles:\s*\[([^\]]*)\]/)?.[1] ?? "").matchAll(
        /"\.\/([^"]+)"/g,
      ),
    ].map((match) => `interfaces/${match[1]}`)
    expect(files.length).toBeGreaterThan(0)
    for (const file of files)
      expect(sort([file]).everything.map((one) => one.file)).toEqual([file])
  })
})

describe("what to compare with", () => {
  const none = { changed: undefined }
  test("a pull request into a release branch is compared with its base", () => {
    expect(
      comparison({
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_BASE_REF: "release-0.52.0",
      }),
    ).toEqual({ from: "HEAD^1", merged: true })
  })

  test("a pull request into master runs every test", () => {
    expect(
      comparison({
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_BASE_REF: "master",
      }),
    ).toMatchObject({ ...none, why: expect.stringContaining("master") })
  })

  test("a push and a run started by hand run every test", () => {
    for (const event of ["push", "workflow_dispatch", "schedule"])
      expect(comparison({ GITHUB_EVENT_NAME: event })).toMatchObject({
        why: expect.stringContaining(event),
      })
  })

  test("here, every test runs unless a base is named", () => {
    expect(comparison({})).toMatchObject({
      why: expect.stringContaining("LOTEK_AFFECTED"),
    })
    expect(comparison({ LOTEK_AFFECTED: "origin/release-0.52.0" })).toEqual({
      from: "origin/release-0.52.0",
      merged: false,
    })
  })

  test("in CI, a base named by hand does not narrow a run that is to be whole", () => {
    expect(
      comparison({ GITHUB_EVENT_NAME: "push", LOTEK_AFFECTED: "HEAD~1" }),
    ).toMatchObject({ why: expect.stringContaining("push") })
  })
})

describe("the tests vitest finds for a file", () => {
  const related = (config: string, ...sources: string[]) => {
    const found = Bun.spawnSync(
      ["node", "scripts/related-tests.mjs", config, ...sources],
      { cwd: join(import.meta.dir, "..") },
    )
    expect(found.stderr.toString() + found.exitCode).toEndWith("0")
    return JSON.parse(found.stdout.toString()) as string[]
  }

  test("a frame component has its model test, and that one alone", () => {
    expect(
      related("vitest.model.config.ts", "src/components/frame/tabs/lt-tabs.ts"),
    ).toEqual(["src/components/frame/tabs/lt-tabs.model.browser.test.ts"])
  }, 60_000)

  test("a stylesheet has the tests that load it, a test file has itself, and neither has every test", () => {
    const every = readdirSync(join(import.meta.dir, "../src"), {
      recursive: true,
    }).filter(
      (name) =>
        String(name).endsWith(".browser.test.ts") &&
        !String(name).endsWith(".model.browser.test.ts"),
    ).length
    const own = "src/components/css/tag/tag.browser.test.ts"
    const sheet = related("vitest.config.ts", "src/components/css/tag/tag.css")
    expect(sheet).toContain(own)
    expect(sheet.length).toBeLessThan(every)
    expect(related("vitest.config.ts", own)).toEqual([own])
    // What the pages' recipes are read through has several, and not all.
    const recipes = related("vitest.config.ts", "src/testing/recipe-pages.ts")
    expect(recipes.length).toBeGreaterThan(3)
    expect(recipes.length).toBeLessThan(every)
  }, 60_000)
})

/*
 * The narrowed run appends `--passWithNoTests` and the files to the command,
 * which may carry `--shard`. With `--passWithNoTests` a filter that picks
 * no file is green, so a vitest that read the files otherwise would run
 * nothing without a word. Here vitest is asked, as the run asks it, which
 * files each shard gets.
 *
 * Undocumented: `getRelevantTestSpecifications(filters)` and the
 * sequencer's `shard()` are what `vitest run --shard` uses, read in vitest
 * 4.1.12 (`createPool` in `cli-api`).
 */
describe("the narrowed run", () => {
  const SHARDS = `
    import { relative } from "node:path"
    import { createVitest } from "vitest/node"
    const [config, project, count, ...files] = process.argv.slice(1)
    const shards = []
    for (let index = 1; index <= Number(count); index++) {
      const vitest = await createVitest("test", {
        config, project, watch: false, run: true, passWithNoTests: true,
        shard: index + "/" + count,
      }, {}, {})
      try {
        const specifications = await vitest.getRelevantTestSpecifications(files)
        const sequencer = new vitest.config.sequence.sequencer(vitest)
        shards.push((await sequencer.shard(specifications))
          .map((one) => relative(process.cwd(), one.moduleId)).sort())
      } finally {
        await vitest.close()
      }
    }
    console.log(JSON.stringify(shards))
  `
  const shards = (
    config: string,
    project: string,
    count: number,
    files: string[],
  ) => {
    const found = Bun.spawnSync(
      [
        "node",
        "--input-type=module",
        "-e",
        SHARDS,
        config,
        project,
        String(count),
        ...files,
      ],
      { cwd: join(import.meta.dir, "..") },
    )
    expect(found.stderr.toString() + found.exitCode).toEndWith("0")
    return JSON.parse(found.stdout.toString()) as string[][]
  }

  test("runs the files it appends, each in one shard, and no other", () => {
    const files = [
      "src/components/css/tag/tag.browser.test.ts",
      "src/components/css/steps/steps.browser.test.ts",
      "src/theme.browser.test.ts",
      "src/components/frame/tabs/lt-tabs-server-answer.browser.test.ts",
    ]
    for (const count of [1, 3, 5]) {
      const got = shards(
        "vitest.config.ts",
        "firefox",
        count,
        narrowed(files).filter((one) => !one.startsWith("--")),
      )
      expect(got.length).toBe(count)
      // Each file once, in one of the shards, and nothing else.
      expect(got.flat().sort()).toEqual([...files].sort())
    }
  }, 120_000)

  test("runs the model test it appends with the model config, and not its ordinary test", () => {
    const model = "src/components/frame/tabs/lt-tabs.model.browser.test.ts"
    expect(
      shards("vitest.model.config.ts", "webkit", 1, [model]).flat(),
    ).toEqual([model])
  }, 60_000)
})

describe("the two ways to find the tests", () => {
  test("are joined, and the text gives each config the tests that are its own", () => {
    const byText = [
      "src/a.browser.test.ts",
      "src/a.model.browser.test.ts",
      "src/b.browser.test.ts",
    ]
    expect(
      joined("vitest.config.ts", ["src/c.browser.test.ts"], byText),
    ).toEqual([
      "src/a.browser.test.ts",
      "src/b.browser.test.ts",
      "src/c.browser.test.ts",
    ])
    expect(joined("vitest.chromium.config.ts", [], byText)).toEqual([
      "src/a.browser.test.ts",
      "src/b.browser.test.ts",
    ])
    expect(
      joined("vitest.model.config.ts", ["src/a.model.browser.test.ts"], byText),
    ).toEqual(["src/a.model.browser.test.ts"])
    expect(joined("vitest.model.config.ts", [], [])).toEqual([])
  })

  test("each config that runs tests is one the split knows", () => {
    const configs = readdirSync(join(import.meta.dir, "..")).filter((name) =>
      /^vitest.*\.config\.ts$/.test(name),
    )
    expect(configs.sort()).toEqual([
      "vitest.chromium.config.ts",
      "vitest.config.ts",
      "vitest.model.config.ts",
    ])
    const model = readFileSync(
      join(import.meta.dir, "../vitest.model.config.ts"),
      "utf8",
    )
    expect(model).toContain('include: ["src/**/*.model.browser.test.ts"]')
    expect(
      readFileSync(join(import.meta.dir, "../vitest.config.ts"), "utf8"),
    ).toContain('exclude: ["src/**/*.model.browser.test.ts"]')
  })

  test("what vitest's graph finds, the text of the files finds too", async () => {
    const PACKAGE = join(import.meta.dir, "..")
    const every = sourceFiles(PACKAGE)
    const text = (file: string) => readFileSync(join(PACKAGE, file), "utf8")
    let compared = 0
    for (const [config, source] of [
      ["vitest.config.ts", "src/components/host-element.ts"],
      ["vitest.config.ts", "src/tokens/tokens.css"],
      ["vitest.config.ts", "src/lt.ts"],
      ["vitest.config.ts", "src/testing/recipe-pages.ts"],
      ["vitest.model.config.ts", "src/testing/model.ts"],
      ["vitest.model.config.ts", "src/components/frame/field/lt-field.ts"],
    ] as const) {
      const found = Bun.spawnSync(
        ["node", "scripts/related-tests.mjs", config, source],
        { cwd: PACKAGE },
      )
      const graph = JSON.parse(found.stdout.toString()) as string[]
      expect(graph.length).toBeGreaterThan(0)
      const byText = readers([source], every, text)
      expect(graph.filter((file) => !byText.includes(file))).toEqual([])
      compared += graph.length
    }
    expect(compared).toBeGreaterThan(50)
  }, 120_000)
})

describe("the command it is given", () => {
  const PACKAGE = join(import.meta.dir, "..")
  const wrapped = (env: Record<string, string>, ...args: string[]) => {
    const child = Bun.spawnSync(["bun", "scripts/affected.ts", ...args], {
      cwd: PACKAGE,
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        ...env,
      },
    })
    return {
      code: child.exitCode,
      out: child.stdout.toString().trim(),
      said: child.stderr.toString(),
    }
  }
  const echo = [
    "vitest.config.ts",
    "--",
    "sh",
    "-c",
    'echo "ran:$*"; exit 7',
    "sh",
    "--shard=1/3",
  ]

  test("runs as it is, and ends as it ends, when every test is to run", () => {
    const surroundings: Record<string, string>[] = [
      { GITHUB_EVENT_NAME: "push" },
      { GITHUB_EVENT_NAME: "pull_request", GITHUB_BASE_REF: "master" },
      {},
      { LOTEK_AFFECTED: "a-branch-that-is-not-there" },
    ]
    for (const env of surroundings) {
      const run = wrapped(env, ...echo)
      expect(run.out).toBe("ran:--shard=1/3")
      expect(run.code).toBe(7)
      expect(run.said).toContain("affected: every test, since ")
    }
  })

  test("is refused without a config, a `--` and a command", () => {
    for (const args of [
      [],
      ["vitest.config.ts"],
      ["--", "echo"],
      ["vitest.config.ts", "--"],
    ])
      expect(wrapped({ GITHUB_EVENT_NAME: "push" }, ...args).code).toBe(2)
  })
})
