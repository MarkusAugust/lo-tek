/**
 * `bun run check`: the steps in `.github/workflows/ci.yml`, run here.
 *
 * The sequence used to be copied out by hand in `package.json`, and drifted
 * from CI without anything saying so. The rendered page, the language
 * server, VS Code, the jar, Rust lint and "Generated files are up to date"
 * were missing, so a push that was green locally could fail in CI on
 * something the local sequence never ran. Now the steps are read from
 * `ci.yml`, and every `run:` is run as CI runs it, in `working-directory`,
 * in the order the jobs and steps appear, with bash and `-eo pipefail`: what
 * CI gives a step with `shell: bash`, and stricter than its `bash -e` for a
 * step without one.
 *
 * What is not run here is in `SKIPPED` with the reason, by job and step. A
 * name there that does not exist in the workflows fails the run, so the list
 * cannot rot: a step that is renamed runs here from then on. A step of a
 * matrix runs once for each part when it reads `matrix.part`, and once
 * otherwise; a local action such as `./.github/actions/prepare` runs its own
 * steps.
 *
 * The workflows with a path filter run too, when the branch touches one of
 * their paths, as on a pull request. `ci-intellij.yml` stood outside, and a
 * live template test failed in CI that nothing here had run.
 *
 * Run with: bun run check
 *
 * `bun run check --affected` runs the same steps, but the browser tests and
 * the model tests only for the files the branch can reach, against
 * `origin/master`, or against what `--affected=<branch>` names. It is for
 * while you work. The run before a release is the one without it.
 */

import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { holdTestSlot } from "../interfaces/scripts/test-slot"
import { runRecorded } from "./check-record"

const ROOT = fileURLToPath(new URL("..", import.meta.url))

// Read by `interfaces/scripts/affected.ts`, in the steps that run vitest.
const flags = process.argv.slice(2)
const affected = flags.find((flag) => /^--affected(=.+)?$/.test(flag))
if (flags.length > (affected ? 1 : 0)) {
  console.error(
    `✗ bun run check takes --affected or --affected=<branch>, and nothing else. Got: ${flags.join(" ")}`,
  )
  process.exit(2)
}
if (affected)
  process.env.LOTEK_AFFECTED = affected.split("=")[1] ?? "origin/master"
else delete process.env.LOTEK_AFFECTED

type Step = {
  name?: string
  run?: string
  uses?: string
  "working-directory"?: string
}
type Job = {
  name?: string
  if?: string
  strategy?: { "fail-fast"?: boolean; matrix?: { part?: Part[] } }
  steps: Step[]
}
/** One part of a job CI runs on several runners, as `matrix.part`. */
type Part = Record<string, string>

/** The same step, skipped in each of the jobs named, for the same reason. */
const inJobs = (jobs: string[], step: string, reason: string) =>
  Object.fromEntries(jobs.map((job) => [`${job}/${step}`, reason]))
const CONTAINER_JOBS = [
  "browsers",
  "hosts",
  "accessibility",
  "docs",
  "patterns",
  "model",
]

/** Jobs and steps that are not run locally, with the reason. */
const SKIPPED = new Map<string, string>(
  Object.entries({
    changes:
      "decides whether CI may skip the heavy jobs because only the presentation changed. Here every job runs",
    presentation:
      "runs the wording and version checks when only the presentation changed. Here `check` runs both in its build",
    windows:
      "the job runs on Windows, and the paths and drives it tests do not exist here",
    ...inJobs(
      ["hosts", "accessibility", "docs"],
      "Update npm",
      "changes the global npm on the machine",
    ),
    ...inJobs(
      CONTAINER_JOBS,
      "Container tools",
      "installs what the CI container lacks. Here the browsers are fetched once with `bun --filter @lo-tek/interfaces browsers`",
    ),
    ...inJobs(
      CONTAINER_JOBS,
      "Trust the checkout",
      "is only needed where the container runs as another user than the checkout",
    ),
    "check/Every part passed":
      "reads the results of the other jobs from CI. Here the run stops at the first step that fails",
    "accessibility/Accessibility tools":
      "installs AT-SPI with apt as root. On macOS `check-accessibility-tree.ts` runs the same script in its own container; on Linux, run `sudo bash interfaces/scripts/accessibility/install.sh` once",
  }),
)

/*
 * What the script understands of a step. Anything else, such as `env`, `if`,
 * `shell` or `continue-on-error`, or `defaults` on the job, would make the
 * script run the step differently from CI without saying so. It stops
 * instead, and has to be taught.
 */
const STEP_KEYS = new Set([
  "name",
  "id",
  "run",
  "uses",
  "with",
  "working-directory",
])
const JOB_KEYS = new Set([
  "name",
  "runs-on",
  // The image only supplies what the machine lacks; the steps run the same.
  "container",
  "steps",
  "needs",
  // Only `matrix.part` and `fail-fast`: each part runs here in turn.
  "strategy",
  "timeout-minutes",
  "permissions",
])
/*
 * The condition on a job the script accepts: CI skips the heavy jobs when
 * only the presentation changed, and the `changes` job decides that. Here
 * every job runs, which is more than CI, never less. Any other `if` on a job
 * stops the script.
 */
const PRESENTATION_ONLY = "needs.changes.outputs.only-presentation == 'true'"
const SKIPPED_BY_CHANGES =
  /^\$\{\{ !cancelled\(\) && needs\.changes\.outputs\.only-presentation != 'true' \}\}$/

const WORKFLOW_KEYS = new Set([
  "name",
  "on",
  "concurrency",
  "jobs",
  "permissions",
])

/** Whether the machine has a display VS Code can open on. See the use below. */
const HAS_DISPLAY =
  process.platform !== "linux" ||
  Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY)

/*
 * CI runs the Node in `.node-version`. A check here on another major version
 * can be green on what fails there, so it stops. A newer patch or minor is
 * only said: `scripts/check-engines.ts` holds the pinned one against the
 * packages, so a difference there cannot hide a version they refuse.
 */
const pinned = (await Bun.file(`${ROOT}.node-version`).text()).trim()
const local = Bun.spawnSync(["node", "--version"]).stdout.toString().trim()
if (local.replace(/^v/, "").split(".")[0] !== pinned.split(".")[0]) {
  console.error(
    `✗ This machine runs Node ${local || "nowhere"}, and CI ${pinned} from .node-version. Install Node ${pinned.split(".")[0]}.`,
  )
  process.exit(1)
}
if (local !== `v${pinned}`)
  console.log(`Node ${local} here, ${pinned} in CI and on Netlify.`)

type Workflow = {
  jobs: Record<string, Job>
  on?: { pull_request?: { paths?: string[] } | null }
}
const parse = async (file: string) =>
  Bun.YAML.parse(
    await Bun.file(`${ROOT}.github/workflows/${file}`).text(),
  ) as Workflow

/*
 * What the branch changes against the branch it goes into, committed or
 * not, as the path filter on a pull request sees it: `origin/master`, or
 * what `--affected=<branch>` names. Against master alone, a branch for a
 * release branch ran the IntelliJ workflow for everything the release
 * branch had and master did not. Without a branch to compare with, every
 * filtered workflow runs: running too much is safe, and too little is not.
 */
const into = process.env.LOTEK_AFFECTED ?? "origin/master"
function changedFiles(): string[] | undefined {
  const git = (...args: string[]) =>
    Bun.spawnSync(["git", ...args], { cwd: ROOT })
  const base = git("merge-base", "HEAD", into)
  if (base.exitCode !== 0) return undefined
  return [
    // Both sides of a rename: a file moved out of a filtered folder still
    // touches it.
    git("diff", "--name-only", "--no-renames", base.stdout.toString().trim()),
    git("ls-files", "--others", "--exclude-standard"),
  ].flatMap((result) => result.stdout.toString().split("\n").filter(Boolean))
}

/** The workflows that run on a pull request with a path filter. */
const FILTERED = ["ci-intellij.yml"]

const workflows: [string, Workflow][] = [["ci.yml", await parse("ci.yml")]]
const changed = changedFiles()
for (const file of FILTERED) {
  const workflow = await parse(file)
  const paths = workflow.on?.pull_request?.paths
  if (!paths?.length) {
    console.error(
      `✗ ${file} has no paths under pull_request. Run it like ci.yml, or take it out of FILTERED.`,
    )
    process.exit(1)
  }
  const globs = paths.map((path) => new Bun.Glob(path))
  const hit = changed?.find((path) => globs.some((glob) => glob.match(path)))
  if (changed && !hit) {
    console.log(
      `${file} does not run: the branch changes none of its paths against ${into}.`,
    )
    continue
  }
  console.log(
    `${file} runs: ${hit ? `the branch changes ${hit}` : `found no ${into} to compare with`}.`,
  )
  workflows.push([file, workflow])
}

const unknown: string[] = []
const used = new Set<string>()
let actions = 0
const steps: { key: string; run: string; cwd: string }[] = []
for (const [file, workflow] of workflows) {
  for (const key of Object.keys(workflow))
    if (!WORKFLOW_KEYS.has(key)) unknown.push(`${file}: ${key}`)
  for (const [jobId, job] of Object.entries(workflow.jobs)) {
    if (SKIPPED.has(jobId)) {
      used.add(jobId)
      // The light job is skipped here, but its condition must stay the
      // mirror of the heavy jobs', or CI would run neither or both.
      if (jobId === "presentation" && job.if !== PRESENTATION_ONLY)
        unknown.push(`presentation: if is not ${PRESENTATION_ONLY}`)
      continue
    }
    const { matrix, ...strategy } = job.strategy ?? {}
    for (const key of Object.keys(strategy))
      if (key !== "fail-fast") unknown.push(`${jobId}: strategy.${key}`)
    for (const key of Object.keys(matrix ?? {}))
      if (key !== "part") unknown.push(`${jobId}: strategy.matrix.${key}`)
    // Each part in turn, with `matrix.part.*` filled in as CI fills it in.
    const parts: (Part | undefined)[] = matrix?.part ?? [undefined]
    for (const key of Object.keys(job))
      if (
        !JOB_KEYS.has(key) &&
        !(key === "if" && SKIPPED_BY_CHANGES.test(String(job.if)))
      )
        unknown.push(`${jobId}: ${key}`)
    for (const step of job.steps) add(jobId, step, parts)
  }
}

/**
 * One step: skipped, set-up only, a local action whose own steps run, or a
 * `run`, once or for each part when it reads `matrix.part`.
 */
function add(
  jobId: string,
  step: Step & { shell?: string },
  parts: (Part | undefined)[],
): void {
  // Against the checkout, also for a step in a local action.
  const cwd = `${ROOT}${step["working-directory"] ?? ""}`
  const key = `${jobId}/${step.name ?? step.uses ?? step.run?.split("\n")[0]}`
  // Skipped before its keys are read: what it is made of does not run.
  if (SKIPPED.has(key)) {
    used.add(key)
    return
  }
  for (const field of Object.keys(step))
    if (!STEP_KEYS.has(field) && !(field === "shell" && step.shell === "bash"))
      unknown.push(`${key}: ${field}`)
  // A local action is steps of the repository's own, such as installing the
  // dependencies, and they run. Another `uses` sets up something the CI
  // machine lacks, such as Java or a cache, which the machine here has.
  if (step.uses?.startsWith("./")) {
    const action = Bun.YAML.parse(
      readFileSync(`${ROOT}${step.uses}/action.yml`, "utf8"),
    ) as { runs?: { using?: string; steps?: Step[] } }
    // Only a composite action is steps; another kind runs code of its own.
    if (action.runs?.using !== "composite") {
      unknown.push(`${key}: runs.using ${action.runs?.using}`)
      return
    }
    for (const inner of action.runs.steps ?? [])
      add(`${jobId}/${step.uses}`, inner, parts)
    return
  }
  if (step.run === undefined) {
    actions += 1
    return
  }
  if (cwd.includes("${{")) unknown.push(`${key}: working-directory ${cwd}`)
  // VS Code needs a display. On Linux without one, as in CI, xvfb-run
  // provides it. If the machine has its own, on macOS or on Linux with
  // `DISPLAY` or `WAYLAND_DISPLAY` set, xvfb-run is removed: it used to run
  // on all Linux, and a machine with a display but without xvfb installed
  // stopped on "xvfb-run: command not found".
  const run = HAS_DISPLAY ? step.run.replace(/^xvfb-run -a /gm, "") : step.run
  // A step that does not read the matrix runs once: here every part is on
  // the same machine.
  const each = run.includes("matrix.part") ? parts : [undefined]
  for (const part of each) {
    const filled = run.replace(
      /\$\{\{ matrix\.part\.(\w+) \}\}/g,
      (whole, field: string) => part?.[field] ?? whole,
    )
    // Any expression left would reach bash, and stop there as a bad
    // substitution after every step before it.
    if (filled.includes("${{"))
      unknown.push(`${key}: ${filled.match(/\$\{\{[^}]*\}\}/)?.[0]}`)
    steps.push({ key: part ? `${key} (${part.name})` : key, run: filled, cwd })
  }
}

if (unknown.length > 0) {
  console.error(
    `✗ A workflow has something scripts/check.ts does not know how to run: ${unknown.join(", ")}. Teach the script, so the steps run as in CI.`,
  )
  process.exit(1)
}

const stale = [...SKIPPED.keys()].filter((key) => !used.has(key))
if (stale.length > 0) {
  console.error(
    `✗ The exceptions in scripts/check.ts do not exist in the workflows: ${stale.join(", ")}. Fix the name, or remove the exception.`,
  )
  process.exit(1)
}
if (steps.length === 0) {
  console.error("✗ Found no steps to run in ci.yml.")
  process.exit(1)
}

let done = 0
const started = performance.now()
// The whole run is one browser run to the machine: the steps find the slot
// in their environment, and no other session starts browsers between two
// of them. See interfaces/scripts/test-slot.ts.
await holdTestSlot("bun run check")
for (const step of steps) {
  console.log(`\n▶ ${step.key}`)
  const at = performance.now()
  // The output is piped, as in CI, where no step has a terminal.
  const result = await runRecorded(
    step.key,
    ["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", step.run],
    {
      cwd: step.cwd,
      // A step that hands a value to a later one writes it to this file, as
      // the IntelliJ workflow does with the platform version.
      env: {
        ...process.env,
        GITHUB_OUTPUT: process.env.GITHUB_OUTPUT ?? "/dev/null",
      },
    },
    ROOT,
  )
  const seconds = ((performance.now() - at) / 1000).toFixed(1)
  if (result.exitCode !== 0) {
    console.error(
      `\n✗ ${step.key} failed after ${seconds} s, as step ${done + 1} of ${steps.length}.`,
    )
    console.error(
      `  The output and what else the machine was doing are kept in ${result.kept}.`,
    )
    if (step.key.endsWith("Generated files are up to date"))
      console.error(
        "  The step asks git whether anything has changed. Locally that includes what you have not committed yet, so commit first and run again.",
      )
    process.exit(result.exitCode ?? 1)
  }
  console.log(`✓ ${step.key} (${seconds} s)`)
  done += 1
}

const minutes = ((performance.now() - started) / 60000).toFixed(1)
if (affected)
  console.log(
    `\nWith --affected: the browser tests and the model tests ran only for what the branch changes against ${process.env.LOTEK_AFFECTED}. Each of those steps says what it chose.`,
  )
console.log(
  `\n${done} of ${steps.length} steps from ${workflows.map(([file]) => file).join(" and ")} are green, in ${minutes} min. Skipped: ${[...SKIPPED.keys()].join(", ")}, and ${actions} steps that set up the CI machine.`,
)
