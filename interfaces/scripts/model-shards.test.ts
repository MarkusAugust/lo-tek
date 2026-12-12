/**
 * How the model tests are split over the runners in CI, held to a rule that
 * stays right when a model test is added.
 *
 * Vitest cuts the files into shards by the sha1 of their path, not by how
 * long they take, and runs `--maxWorkers` of them at once. A shard with no
 * more files than workers gives each file a worker of its own, so it takes
 * as long as its longest file, whichever files the hash put together, and
 * no split by file can do better. With more files than workers, two long
 * ones can share a worker: WebKit ran all nine on three workers, 433 to
 * 619 s against 261 to 397 for the longest file (from the logs of four CI
 * runs on 2026-12-05 to 2026-12-12). So, for every engine that runs files at
 * once, the parts in `ci.yml` must be at least the files divided by the
 * workers. Firefox runs one file at a time (vitest.config.ts), where a
 * shard takes the sum, and the rule does not apply.
 *
 * Run with: bun test ./scripts/, or as part of `bun run build`.
 */

import { expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import base from "../vitest.config"

const ROOT = join(import.meta.dir, "../..")

type Part = { name: string; project: string; shard: string }
type Workflow = {
  jobs: Record<
    string,
    {
      strategy?: { matrix?: { part?: Part[] } }
      steps: { name?: string; run?: string }[]
    }
  >
}

const workflow = Bun.YAML.parse(
  readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
) as Workflow
const model = workflow.jobs.model
const run = model.steps.find((step) => step.name === "Model tests")?.run ?? ""
const workers = Number(/--maxWorkers=(\d+)/.exec(run)?.[1])

const files = (
  readdirSync(join(import.meta.dir, "../src"), { recursive: true }) as string[]
).filter((name) => name.endsWith(".model.browser.test.ts"))

/** The engines that run one file at a time, read from the vitest config. */
const oneAtATime = new Set<string>(
  (base.test?.browser?.instances ?? [])
    .filter((instance) => instance.fileParallelism === false)
    .map((instance) => instance.browser),
)

test("reads the model job, its workers and the model tests", () => {
  expect(run).toContain("vitest.model.config.ts")
  expect(workers).toBeGreaterThan(0)
  expect(files.length).toBeGreaterThan(5)
  expect([...oneAtATime]).toEqual(["firefox"])
})

test("gives every model test a worker of its own in the engines that run files at once", () => {
  const parts = model.strategy?.matrix?.part ?? []
  const engines = [...new Set(parts.map((part) => part.project))]
  expect(engines.sort()).toEqual(["chromium", "firefox", "webkit"])
  for (const engine of engines) {
    const own = parts.filter((part) => part.project === engine)
    // The parts of an engine are 1/n to n/n, each once.
    expect(own.map((part) => part.shard).sort()).toEqual(
      own.map((_, index) => `${index + 1}/${own.length}`).sort(),
    )
    if (oneAtATime.has(engine)) continue
    // Vitest's shards differ by at most one file.
    const most = Math.ceil(files.length / own.length)
    expect(
      most,
      `${engine}: ${files.length} model tests in ${own.length} parts is ${most} in one part, on ${workers} workers. Give ${engine} ${Math.ceil(files.length / workers)} parts in the model job in ci.yml.`,
    ).toBeLessThanOrEqual(workers)
  }
})
