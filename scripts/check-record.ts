/**
 * What `bun run check` keeps when a step fails: the step's output, and what
 * else the machine was doing while the step ran.
 *
 * Browser tests have failed in a full run while other work used the machine,
 * and passed again alone. CPU load made on purpose, several WebKit runs at
 * once and Chromium beside WebKit did not bring those failures back
 * (2026-12-01), so the next one is kept together with what ran beside it.
 *
 * The output goes to the terminal as before, and to a file. The machine is
 * sampled every ten seconds: load, free memory and the busiest processes.
 * When the step passes, both are thrown away. When it fails, they are moved
 * to `.check/failures/<time>-<step>/`, which git ignores.
 */

import {
  appendFileSync,
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { freemem, loadavg, totalmem } from "node:os"
import { join } from "node:path"

const EVERY_MS = 10_000
const PROCESSES = 15

/** Load, memory and the busiest processes, as lines of text. */
function sample(): string {
  const [one, five, fifteen] = loadavg().map((n) => n.toFixed(2))
  const free = (freemem() / 2 ** 30).toFixed(1)
  const total = (totalmem() / 2 ** 30).toFixed(1)
  // `ps -A -o` with these fields is the same on macOS and Linux. Sorted
  // here, since the flag for sorting is not.
  const ps = Bun.spawnSync(["ps", "-A", "-o", "pcpu=,pmem=,etime=,args="])
  const busiest = ps.stdout
    .toString()
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => ({ cpu: Number.parseFloat(line), line: line.trim() }))
    .sort((a, b) => b.cpu - a.cpu)
    .slice(0, PROCESSES)
    .map(({ line }) => `  ${line.slice(0, 200)}`)
  return [
    `${new Date().toISOString()}  load ${one} ${five} ${fifteen}  free ${free} of ${total} GiB`,
    "  %CPU %MEM  ELAPSED  COMMAND",
    ...busiest,
    "",
  ].join("\n")
}

/**
 * Runs one step with bash as CI does, and keeps its output and the samples
 * of the machine if it fails. Returns the exit code, and where the record
 * was kept.
 */
export async function runRecorded(
  key: string,
  command: string[],
  options: { cwd: string; env: Record<string, string | undefined> },
  root: string,
): Promise<{ exitCode: number; kept?: string }> {
  const folder = join(root, ".check")
  mkdirSync(folder, { recursive: true })
  const output = join(folder, "step.log")
  const machine = join(folder, "machine.log")
  writeFileSync(output, `▶ ${key}\n`)
  writeFileSync(machine, sample())
  const sampler = setInterval(() => appendFileSync(machine, sample()), EVERY_MS)

  const child = Bun.spawn(command, {
    cwd: options.cwd,
    env: options.env,
    stdin: "inherit",
    stdout: "pipe",
    stderr: "pipe",
  })
  const tee = async (
    stream: ReadableStream<Uint8Array>,
    to: NodeJS.WriteStream,
  ) => {
    for await (const chunk of stream) {
      to.write(chunk)
      appendFileSync(output, chunk)
    }
  }
  await Promise.all([
    tee(child.stdout, process.stdout),
    tee(child.stderr, process.stderr),
  ])
  const exitCode = await child.exited
  clearInterval(sampler)
  if (exitCode === 0) {
    rmSync(output, { force: true })
    rmSync(machine, { force: true })
    return { exitCode }
  }

  appendFileSync(machine, sample())
  const name = `${new Date().toISOString().replaceAll(":", "-")}-${key.replace(/[^\w.-]+/g, "-").slice(0, 80)}`
  const kept = join(folder, "failures", name)
  mkdirSync(kept, { recursive: true })
  renameSync(output, join(kept, "step.log"))
  renameSync(machine, join(kept, "machine.log"))
  return { exitCode, kept }
}
