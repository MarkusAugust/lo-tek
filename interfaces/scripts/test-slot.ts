/**
 * One browser run at a time on this machine, across checkouts and sessions.
 *
 * Browser tests have failed at random while another run used the browsers:
 * Firefox did not answer before the deadline, WebKit closed its page, and the
 * model tests took 21 minutes against 5 and stopped on their timeouts. The
 * rule against two runs at once was a sentence in a file, and a second
 * session in another worktree had no way to know that a run was going.
 *
 * Whatever starts a browser asks here first. The slot is a file outside the
 * checkout, so every worktree sees the same one, and it names its holder:
 * the one that waits prints who it waits for. It waits until a deadline and
 * then exits with `SLOT_TIMEOUT`, which is not the code of a failed test.
 *
 * - `LOTEK_TEST_SLOTS`: how many runs at once. 1 if not set, 0 for no limit.
 * - `LOTEK_TEST_SLOT_WAIT`: seconds to wait. 45 minutes if not set.
 * - `LOTEK_TEST_SLOT_DIR`: where the files are, `~/.cache/lo-tek/test-slots`
 *   if not set.
 * - `LOTEK_TEST_SLOT`: set by the holder for what it starts, so `bun run
 *   check` and the vitest it runs are one run and not two.
 *   Undocumented: `Bun.spawn` without `env` gives the child the environment
 *   the process started with, seen in Bun 1.4.4. A holder that starts a
 *   browser run with it passes `env: { ...process.env }`.
 *
 * In CI nothing is taken: each job has a machine to itself.
 *
 * Only `node:` modules, since vitest loads this in Node, as its global setup.
 */

import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import {
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

/** The exit code of a run that gave up waiting. EX_TEMPFAIL in sysexits.h. */
export const SLOT_TIMEOUT = 75

/** A file younger than this that cannot be read is one being written. */
const BEING_WRITTEN_MS = 5_000
const DEFAULT_WAIT_S = 45 * 60

export type Holder = {
  id: string
  pid: number
  /** When the process started, as `ps` says it, so a pid used again is seen. */
  started: string
  cwd: string
  command: string
  what: string
  since: string
}

type Env = Record<string, string | undefined>

export type Options = {
  /** What the run is, for the one that waits. */
  what?: string
  directory?: string
  env?: Env
  now?: () => number
  /**
   * For the tests: called where a process that stands still, as under a
   * closed lid, or that is killed, could do harm. `clearing` is between the
   * read of a file left behind and its removal, `linking` between writing
   * the holder's file beside the slot and linking it into place.
   */
  pause?: (at: "clearing" | "linking") => void
}

export type Taken =
  | {
      taken: true
      /** True when the run that started this one holds the slot. */
      inherited: boolean
      id: string
      release: () => void
    }
  | { taken: false; holders: Holder[] }

export class SlotTimeout extends Error {}

/**
 * When a process started, and whether it is one that has ended and that its
 * parent has not waited for. Such a process still has its pid, and holds
 * nothing.
 */
function seen(pid: number): { started: string; ended: boolean } {
  // Linux: the start in ticks since the machine started, which does not move
  // with the clock as the time `ps` works out from it does. The name in
  // brackets can hold spaces and brackets, so the fields are counted from
  // the last one: the state is the first after it, and the start the 20th.
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8")
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ")
    if (fields.length > 19)
      return {
        started: `tick ${fields[19]}`,
        ended: fields[0] === "Z" || fields[0] === "X",
      }
  } catch {}
  try {
    // `ps` writes the time in the language and the time zone of the one
    // that asks, and the holder and the one that waits can differ in both.
    const [state = "", ...time] = execFileSync(
      "ps",
      ["-p", String(pid), "-o", "stat=,lstart="],
      {
        env: { PATH: process.env.PATH, LC_ALL: "C", TZ: "UTC" },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    )
      .trim()
      .split(/\s+/)
    return { started: time.join(" "), ended: state.startsWith("Z") }
  } catch {
    return { started: "", ended: false }
  }
}

function holds(holder: Holder): boolean {
  try {
    process.kill(holder.pid, 0)
  } catch (error) {
    // EPERM is a process of another user, which is a process.
    if ((error as NodeJS.ErrnoException).code !== "EPERM") return false
  }
  const now = seen(holder.pid)
  if (now.ended) return false
  // Without a start time on one of the sides, the pid is all there is.
  return !holder.started || now.started === "" || now.started === holder.started
}

/** A number written in the environment, or what holds when none is. */
function numberFrom(env: Env, name: string, otherwise: number, is: string) {
  const written = env[name]
  if (written === undefined || written === "") return otherwise
  // `Number(" ")` is 0, which here would mean no limit and no waiting.
  if (!/^\d+(\.\d+)?$/.test(written))
    throw new Error(`${name} is "${written}". It is ${is}.`)
  return Number(written)
}

function slotsFrom(env: Env): number {
  if (env.CI && env.CI !== "false" && env.CI !== "0") return 0
  const slots = numberFrom(
    env,
    "LOTEK_TEST_SLOTS",
    1,
    "the number of browser runs at once: 1, 2, or 0 for no limit",
  )
  if (!Number.isInteger(slots))
    throw new Error(
      `LOTEK_TEST_SLOTS is "${env.LOTEK_TEST_SLOTS}". It is a whole number.`,
    )
  return slots
}

type Read =
  | { state: "free" }
  /** `slot` is the id of the run that holds it, `holder` the process that still runs. */
  | { state: "held"; holder?: Holder; slot?: string }
  | { state: "left"; raw: string }

function parse(raw: string): Holder | undefined {
  try {
    const parsed = JSON.parse(raw)
    if (typeof parsed?.pid === "number" && typeof parsed?.id === "string")
      return {
        started: "",
        cwd: "",
        command: "",
        what: "",
        since: "",
        ...parsed,
      }
  } catch {}
  return undefined
}

/**
 * The file of a run that goes through on the slot of the run that started
 * it (`with-<that run>-<this one>.json`). While one of them runs, the slot
 * is held, also after the run that took it has been killed: `bun run check`
 * ended by SIGTERM left vitest and its browsers running, and the slot free.
 */
const COMPANION = /^with-(.+)-([^-]+-[^-]+-[^-]+-[^-]+-[^-]+)\.json$/
const companion = (directory: string, slot: string, id: string) =>
  join(directory, `with-${slot}-${id}.json`)

function companions(directory: string, slot: string): Holder[] {
  let names: string[]
  try {
    names = readdirSync(directory)
  } catch {
    return []
  }
  return names.flatMap((name) => {
    if (name.match(COMPANION)?.[1] !== slot) return []
    try {
      const holder = parse(readFileSync(join(directory, name), "utf8"))
      return holder ? [holder] : []
    } catch {
      return []
    }
  })
}

function read(directory: string, path: string, now: number): Read {
  let raw: string
  try {
    raw = readFileSync(path, "utf8")
  } catch {
    return { state: "free" }
  }
  const holder = parse(raw)
  if (holder) {
    if (holds(holder)) return { state: "held", holder, slot: holder.id }
    const going = companions(directory, holder.id).find(holds)
    return going
      ? { state: "held", holder: going, slot: holder.id }
      : { state: "left", raw }
  }
  let age = Number.POSITIVE_INFINITY
  try {
    age = now - statSync(path).mtimeMs
  } catch {}
  return age < BEING_WRITTEN_MS ? { state: "held" } : { state: "left", raw }
}

/**
 * Takes away what dead processes left beside the slots: a file written and
 * never linked, by a process killed between the two, and the file of a run
 * inside a run. Nothing else reads them.
 */
function sweep(directory: string, now: number) {
  let names: string[]
  try {
    names = readdirSync(directory)
  } catch {
    return
  }
  for (const name of names) {
    if (!name.endsWith(".writing") && !COMPANION.test(name)) continue
    const path = join(directory, name)
    const holder = (() => {
      try {
        return parse(readFileSync(path, "utf8"))
      } catch {
        return undefined
      }
    })()
    if (holder ? !holds(holder) : olderThanWriting(path, now))
      try {
        unlinkSync(path)
      } catch {}
  }
}

/**
 * Removes a file its holder left behind, if it is still that file. Two that
 * find it at once must not both remove: the second would remove the file the
 * first has just made its own. So one at a time, behind a folder, which
 * `mkdir` makes for one caller only.
 *
 * The one inside writes its own file in the folder, and the folder is its
 * own for as long as that process runs, however long it stands still. The
 * folder used to be taken away when it was five seconds old, and a process
 * stopped in there, as under a closed lid, then removed the next holder's
 * file. Now only a folder whose process is dead is taken away, or an empty
 * one, five seconds old, of a process that died before it wrote; `rmdir`
 * takes away only an empty folder.
 */
function clear(
  directory: string,
  path: string,
  raw: string,
  now: number,
  pause: Options["pause"],
) {
  const door = join(directory, "clearing")
  const name = `${randomUUID()}.json`
  const mine = join(door, name)
  try {
    mkdirSync(door)
  } catch {
    leftInTheDoor(door, now)
    return
  }
  try {
    writeFileSync(
      mine,
      JSON.stringify({
        id: name,
        pid: process.pid,
        started: seen(process.pid).started,
      }),
      { flag: "wx" },
    )
    // A process that stood still between `mkdir` and the write can find
    // the folder taken away and made again by another, who is then inside.
    if (readdirSync(door).join() !== name) throw new Error("not alone")
  } catch {
    try {
      unlinkSync(mine)
    } catch {}
    try {
      rmdirSync(door)
    } catch {}
    return
  }
  try {
    if (readFileSync(path, "utf8") === raw) {
      pause?.("clearing")
      unlinkSync(path)
    }
  } catch {
  } finally {
    try {
      unlinkSync(mine)
    } catch {}
    try {
      rmdirSync(door)
    } catch {}
  }
}

function olderThanWriting(path: string, now: number): boolean {
  try {
    return now - statSync(path).mtimeMs > BEING_WRITTEN_MS
  } catch {
    return true
  }
}

/** Opens the folder of `clear()` again, if the one inside has died. */
function leftInTheDoor(door: string, now: number) {
  let names: string[]
  try {
    names = readdirSync(door)
  } catch {
    return
  }
  for (const name of names) {
    const path = join(door, name)
    let holder: Holder | undefined
    try {
      holder = parse(readFileSync(path, "utf8"))
    } catch {}
    // A file that cannot be read is one being written, unless it is old:
    // a process killed between opening it and writing it leaves it empty.
    if (holder ? holds(holder) : !olderThanWriting(path, now)) return
    try {
      unlinkSync(path)
    } catch {}
  }
  try {
    if (names.length > 0 || now - statSync(door).mtimeMs > BEING_WRITTEN_MS)
      rmdirSync(door)
  } catch {}
}

/** Takes a slot if one is free, and says who holds them if none is. */
export function takeSlot(options: Options = {}): Taken {
  const env = options.env ?? process.env
  const now = (options.now ?? Date.now)()
  const none = {
    taken: true,
    inherited: false,
    id: "",
    release: () => {},
  } as const
  const slots = slotsFrom(env)
  if (slots === 0) return none

  const directory =
    options.directory ||
    env.LOTEK_TEST_SLOT_DIR ||
    join(homedir(), ".cache", "lo-tek", "test-slots")
  try {
    mkdirSync(directory, { recursive: true })
  } catch (error) {
    throw new Error(
      `The folder for the browser slot, ${directory}, cannot be made: ${(error as Error).message}. LOTEK_TEST_SLOT_DIR names another folder, which every session on the machine must share, and LOTEK_TEST_SLOTS=0 runs without the slot.`,
    )
  }
  const paths = Array.from({ length: slots }, (_, index) =>
    join(directory, `slot-${index}.json`),
  )

  const mine: Holder = {
    id: randomUUID(),
    pid: process.pid,
    started: seen(process.pid).started,
    cwd: process.cwd(),
    command: process.argv.join(" ").slice(0, 300),
    what: options.what ?? "",
    since: new Date().toISOString(),
  }
  // Every slot is read before one is taken: with two slots, the run that
  // started this one can hold the second while the first is free.
  sweep(directory, now)
  const found = paths.map((path) => {
    const first = read(directory, path, now)
    if (first.state !== "left") return first
    clear(directory, path, first.raw, now, options.pause)
    return read(directory, path, now)
  })
  for (const slot of found)
    if (
      slot.state === "held" &&
      slot.slot !== undefined &&
      slot.slot === env.LOTEK_TEST_SLOT
    ) {
      // Asked again by the process that holds it, as vitest's setup is.
      if (slot.holder?.pid === process.pid)
        return { ...none, inherited: true, id: slot.slot }
      const path = companion(directory, slot.slot, mine.id)
      writeFileSync(path, JSON.stringify(mine, null, 2))
      let released = false
      const release = () => {
        if (released) return
        released = true
        process.off("exit", release)
        try {
          unlinkSync(path)
        } catch {}
      }
      process.on("exit", release)
      return { taken: true, inherited: true, id: slot.slot, release }
    }

  const holders: Holder[] = []
  for (const [index, path] of paths.entries()) {
    const slot = found[index] as Read
    if (slot.state !== "free") {
      if (slot.state === "held" && slot.holder) holders.push(slot.holder)
      continue
    }
    // The file appears whole or not at all: written beside, then linked.
    // `link` fails when the name is taken, so of two only one gets it.
    const beside = join(directory, `${mine.id}.writing`)
    writeFileSync(beside, JSON.stringify(mine, null, 2))
    options.pause?.("linking")
    try {
      linkSync(beside, path)
    } catch {
      const winner = read(directory, path, now)
      if (winner.state === "held" && winner.holder) holders.push(winner.holder)
      continue
    } finally {
      unlinkSync(beside)
    }

    const before = env.LOTEK_TEST_SLOT
    env.LOTEK_TEST_SLOT = mine.id
    let released = false
    const release = () => {
      if (released) return
      released = true
      process.off("exit", release)
      if (env.LOTEK_TEST_SLOT === mine.id) {
        if (before === undefined) delete env.LOTEK_TEST_SLOT
        else env.LOTEK_TEST_SLOT = before
      }
      try {
        if ((JSON.parse(readFileSync(path, "utf8")) as Holder).id === mine.id)
          unlinkSync(path)
      } catch {}
    }
    process.on("exit", release)
    return { taken: true, inherited: false, id: mine.id, release }
  }
  return { taken: false, holders }
}

function describe(holders: Holder[]): string {
  if (holders.length === 0) return "a run that is just starting"
  return holders
    .map((holder) => {
      const since = new Date(holder.since)
      const clock = Number.isNaN(since.getTime())
        ? "an unknown time"
        : since.toTimeString().slice(0, 5)
      return `pid ${holder.pid}${holder.what ? `, ${holder.what}` : ""}, since ${clock}, in ${holder.cwd}: ${holder.command}`
    })
    .join("\n  and ")
}

/**
 * Waits for a slot. Says once who it waits for, and again every minute.
 * Throws `SlotTimeout` at the deadline.
 */
export async function waitForSlot(
  options: Options & {
    pollMs?: number
    againMs?: number
    say?: (line: string) => void
  } = {},
): Promise<Extract<Taken, { taken: true }>> {
  const env = options.env ?? process.env
  const say = options.say ?? ((line: string) => console.error(line))
  const waitS = numberFrom(
    env,
    "LOTEK_TEST_SLOT_WAIT",
    DEFAULT_WAIT_S,
    "the number of seconds to wait for another browser run",
  )
  const began = Date.now()
  let saidAt = Number.NEGATIVE_INFINITY
  for (;;) {
    const taken = takeSlot(options)
    if (taken.taken) return taken
    const waited = Date.now() - began
    if (waited >= waitS * 1000)
      throw new SlotTimeout(
        `Gave up after ${Math.round(waited / 1000)} s: another browser run still holds the slot.\n  ${describe(taken.holders)}\nNo test was run. LOTEK_TEST_SLOT_WAIT is the number of seconds to wait, and LOTEK_TEST_SLOTS=2 lets two runs go at once.`,
      )
    if (waited - saidAt >= (options.againMs ?? 60_000)) {
      saidAt = waited
      say(
        `Waiting for another browser run to finish, since two at once give random failures.\n  ${describe(taken.holders)}`,
      )
    }
    await new Promise((done) => setTimeout(done, options.pollMs ?? 1000))
  }
}

/**
 * For a script or a test run: waits for a slot and holds it until the
 * process ends. At the deadline the process exits with `SLOT_TIMEOUT`.
 * Returns the function that gives the slot back before that.
 *
 * Nothing listens for signals. A handler here changed how a script ends:
 * exit code 1 and not the signal, vitest's own 130 and 143 lost, and a
 * script waiting in `Bun.spawnSync` that no longer ended on SIGTERM. A run
 * that is interrupted leaves its file, and the next one sees that the holder
 * is gone.
 */
export async function holdTestSlot(what: string): Promise<() => void> {
  try {
    const taken = await waitForSlot({ what })
    return taken.release
  } catch (error) {
    if (!(error instanceof SlotTimeout)) throw error
    console.error(`✗ ${error.message}`)
    process.exit(SLOT_TIMEOUT)
  }
}
