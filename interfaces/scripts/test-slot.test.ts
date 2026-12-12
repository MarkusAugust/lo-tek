import { afterEach, describe, expect, test } from "bun:test"
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  type Holder,
  SLOT_TIMEOUT,
  SlotTimeout,
  takeSlot,
  waitForSlot,
} from "./test-slot"

const MODULE = join(import.meta.dir, "test-slot.ts")
const folders: string[] = []
const releases: Array<() => void> = []

function folder(): string {
  const made = mkdtempSync(join(tmpdir(), "lotek-slot-test-"))
  folders.push(made)
  return made
}

/** Takes a slot as this process, and gives it back when the test is over. */
function take(directory: string, more: Parameters<typeof takeSlot>[0] = {}) {
  const taken = takeSlot({ directory, env: {}, ...more })
  if (taken.taken) releases.push(taken.release)
  return taken
}

const started: Array<{ kill: (signal?: number | NodeJS.Signals) => void }> = []

afterEach(() => {
  for (const child of started.splice(0)) child.kill("SIGKILL")
  for (const release of releases.splice(0)) release()
  for (const made of folders.splice(0))
    rmSync(made, { recursive: true, force: true })
})

/** A pid that was a process a moment ago, and is none now. */
function deadPid(): number {
  const gone = Bun.spawnSync(["true"])
  expect(gone.exitCode).toBe(0)
  return gone.pid
}

/**
 * Another process that asks for a slot. It prints `took`, `inherited` or
 * `refused <pid of the holder>`, holds for `holdMs`, and exits with the
 * code `holdTestSlot` or the script gives.
 */
function other(
  directory: string,
  options: { env?: Record<string, string>; holdMs?: number; wait?: boolean },
) {
  const body = options.wait
    ? `const { holdTestSlot } = await import(${JSON.stringify(MODULE)})
       await holdTestSlot("a test")
       console.log("took")`
    : `const { takeSlot } = await import(${JSON.stringify(MODULE)})
       const taken = takeSlot()
       console.log(taken.taken ? (taken.inherited ? "inherited" : "took") : "refused " + taken.holders.map((holder) => holder.pid).join(","))`
  const child = Bun.spawn(
    [
      "bun",
      "-e",
      `${body}\nawait new Promise((done) => setTimeout(done, ${options.holdMs ?? 0}))`,
    ],
    {
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        LOTEK_TEST_SLOT_DIR: directory,
        ...options.env,
      },
      stdout: "pipe",
      stderr: "pipe",
    },
  )
  started.push(child)
  return child
}

async function ended(child: ReturnType<typeof other>) {
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  return { out: out.trim(), err: err.trim(), code }
}

describe("one slot", () => {
  test("the second to ask is refused, and told who holds it", () => {
    const directory = folder()
    const first = take(directory, { what: "the browser tests" })
    expect(first.taken).toBe(true)

    const second = take(directory)
    expect(second.taken).toBe(false)
    if (second.taken) return
    expect(second.holders).toHaveLength(1)
    const holder = second.holders[0] as Holder
    expect(holder.pid).toBe(process.pid)
    expect(holder.cwd).toBe(process.cwd())
    expect(holder.what).toBe("the browser tests")
    expect(Number.isNaN(Date.parse(holder.since))).toBe(false)
  })

  test("it is free again when the holder gives it back", () => {
    const directory = folder()
    const first = take(directory)
    if (!first.taken) throw new Error("the first was refused")
    first.release()
    expect(take(directory).taken).toBe(true)
  })

  test("giving it back twice does not take it from the next holder", () => {
    const directory = folder()
    const first = take(directory)
    if (!first.taken) throw new Error("the first was refused")
    first.release()
    expect(take(directory).taken).toBe(true)
    first.release()
    expect(take(directory).taken).toBe(false)
  })

  test("a holder that is dead does not hold it", () => {
    const directory = folder()
    const dead: Holder = {
      id: "left-behind",
      pid: deadPid(),
      started: "",
      cwd: "/somewhere",
      command: "vitest",
      what: "a run that was killed",
      since: new Date().toISOString(),
    }
    writeFileSync(join(directory, "slot-0.json"), JSON.stringify(dead))
    expect(take(directory).taken).toBe(true)
  })

  test("a pid that now belongs to another process does not hold it", () => {
    const directory = folder()
    const reused: Holder = {
      id: "left-behind",
      pid: process.pid,
      started: "Thu Jan  1 00:00:00 1970",
      cwd: "/somewhere",
      command: "vitest",
      what: "a run from before the machine was restarted",
      since: new Date().toISOString(),
    }
    writeFileSync(join(directory, "slot-0.json"), JSON.stringify(reused))
    expect(take(directory).taken).toBe(true)
  })

  test("a file that was being written a moment ago holds it, and an old one that cannot be read does not", () => {
    const directory = folder()
    writeFileSync(join(directory, "slot-0.json"), "{")
    expect(take(directory).taken).toBe(false)
    expect(take(directory, { now: () => Date.now() + 60_000 }).taken).toBe(true)
  })

  test("of eight processes that ask at once, one gets it", async () => {
    const directory = folder()
    const all = await Promise.all(
      Array.from({ length: 8 }, () =>
        ended(other(directory, { holdMs: 1500 })),
      ),
    )
    expect(all.map((one) => one.code)).toEqual(Array(8).fill(0))
    expect(all.filter((one) => one.out === "took")).toHaveLength(1)
    expect(all.filter((one) => one.out.startsWith("refused "))).toHaveLength(7)
  })

  test("of eight processes that find a dead holder at once, one gets it", async () => {
    const directory = folder()
    writeFileSync(
      join(directory, "slot-0.json"),
      JSON.stringify({ id: "left-behind", pid: deadPid(), started: "" }),
    )
    const all = await Promise.all(
      Array.from({ length: 8 }, () =>
        ended(other(directory, { holdMs: 1500 })),
      ),
    )
    expect(all.map((one) => one.err)).toEqual(Array(8).fill(""))
    expect(all.filter((one) => one.out === "took")).toHaveLength(1)
    expect(all.filter((one) => one.out.startsWith("refused"))).toHaveLength(7)
  })

  test("a process that ends gives it back, and one that is killed leaves nothing that holds", async () => {
    const directory = folder()
    expect((await ended(other(directory, {}))).out).toBe("took")
    expect(readdirSync(directory)).toEqual([])

    const killed = other(directory, { holdMs: 60_000 })
    const reader = killed.stdout.getReader()
    expect(new TextDecoder().decode((await reader.read()).value).trim()).toBe(
      "took",
    )
    expect(take(directory).taken).toBe(false)
    killed.kill("SIGKILL")
    await killed.exited
    expect(take(directory).taken).toBe(true)
  })
})

describe("a holder and the one that asks, in different surroundings", () => {
  // `ps` writes the start of a process in the language and the time zone of
  // the one that asks. A terminal in Norwegian beside a session in C is two
  // such, and the holder looked like a pid that had been used again.
  for (const [name, holder, asker] of [
    ["time zone", { TZ: "Europe/Oslo" }, { TZ: "UTC" }],
    ["language", { LC_ALL: "nb_NO.UTF-8" }, { LC_ALL: "C" }],
  ] as const)
    test(`a holder that runs holds the slot against a run with another ${name}`, async () => {
      const directory = folder()
      const first = other(directory, { env: holder, holdMs: 60_000 })
      const reader = first.stdout.getReader()
      expect(new TextDecoder().decode((await reader.read()).value).trim()).toBe(
        "took",
      )
      const second = await ended(other(directory, { env: asker }))
      first.kill("SIGKILL")
      await first.exited
      expect(second.out).toBe(`refused ${first.pid}`)
    })
})

describe("a script that is interrupted", () => {
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    test(`ends by ${signal} as it did without the slot, and holds nothing afterwards`, async () => {
      const wait = "await new Promise((done) => setTimeout(done, 60000))"
      const without = Bun.spawn(["bun", "-e", `console.log("runs")\n${wait}`], {
        stdout: "pipe",
      })
      await without.stdout.getReader().read()
      without.kill(signal)
      await without.exited

      const directory = folder()
      const held = other(directory, { wait: true, holdMs: 60_000 })
      const reader = held.stdout.getReader()
      expect(new TextDecoder().decode((await reader.read()).value).trim()).toBe(
        "took",
      )
      held.kill(signal)
      await held.exited
      expect({ code: held.exitCode, signal: held.signalCode }).toEqual({
        code: without.exitCode,
        signal: without.signalCode,
      })
      expect(take(directory).taken).toBe(true)
    })

  test("ends on SIGTERM while it waits in Bun.spawnSync, as the accessibility tree waits for its container", async () => {
    const directory = folder()
    const held = Bun.spawn(
      [
        "bun",
        "-e",
        `const { holdTestSlot } = await import(${JSON.stringify(MODULE)})
         await holdTestSlot("a script")
         console.log("holds")
         Bun.spawnSync(["sleep", "4"])`,
      ],
      {
        env: {
          PATH: process.env.PATH ?? "",
          HOME: process.env.HOME ?? "",
          LOTEK_TEST_SLOT_DIR: directory,
        },
        stdout: "pipe",
      },
    )
    await held.stdout.getReader().read()
    const at = performance.now()
    held.kill("SIGTERM")
    await held.exited
    expect(performance.now() - at).toBeLessThan(2000)
  })
})

/** Waits until a process is stopped, as `ps` says it. */
async function stopped(pid: number) {
  for (let i = 0; i < 200; i++) {
    const state = Bun.spawnSync(["ps", "-o", "stat=", "-p", String(pid)])
      .stdout.toString()
      .trim()
    if (state.startsWith("T")) return
    await Bun.sleep(25)
  }
  throw new Error(`process ${pid} did not stop`)
}

/** Lines from a process's output, one at a time. */
function lines(child: { stdout: ReadableStream<Uint8Array> }) {
  const reader = child.stdout.getReader()
  let buffer = ""
  return async () => {
    for (;;) {
      const at = buffer.indexOf("\n")
      if (at >= 0) {
        const line = buffer.slice(0, at)
        buffer = buffer.slice(at + 1)
        return line
      }
      const { value, done } = await reader.read()
      if (done) return buffer
      buffer += new TextDecoder().decode(value)
    }
  }
}

describe("a process that stands still or is killed at the wrong moment", () => {
  const environment = (directory: string) => ({
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "",
    LOTEK_TEST_SLOT_DIR: directory,
  })

  test("one that stops between reading a file left behind and removing it, for longer than a file takes to write, removes no one else's file", async () => {
    const directory = folder()
    writeFileSync(
      join(directory, "slot-0.json"),
      JSON.stringify({ id: "left-behind", pid: deadPid(), started: "" }),
    )
    // Stops itself where a closed lid could stop it.
    const child = Bun.spawn(
      [
        "bun",
        "-e",
        `const { takeSlot } = await import(${JSON.stringify(MODULE)})
         const taken = takeSlot({ pause: (at) => { if (at === "clearing") process.kill(process.pid, "SIGSTOP") } })
         console.log(taken.taken ? "took " + taken.id : "refused")
         await new Promise((done) => setTimeout(done, 60000))`,
      ],
      { env: environment(directory), stdout: "pipe", stderr: "inherit" },
    )
    started.push(child)
    await stopped(child.pid)
    // Six seconds later, as the others see it, two others ask.
    const later = () => Date.now() + 6_000
    const others = [
      take(directory, { now: later }),
      take(directory, { now: later }),
    ]
    child.kill("SIGCONT")
    const said = await lines(child)()
    const holders = [
      ...others.flatMap((one) => (one.taken ? [one.id] : [])),
      ...(said.startsWith("took ") ? [said.slice(5)] : []),
    ]
    expect(holders).toHaveLength(1)
    const file = JSON.parse(
      readFileSync(join(directory, "slot-0.json"), "utf8"),
    ) as Holder
    expect(file.id).toBe(holders[0])
  })

  test("an empty file left in the folder of clear(), as by a kill between its open and its write, does not block the slot for good", () => {
    const directory = folder()
    writeFileSync(
      join(directory, "slot-0.json"),
      JSON.stringify({ id: "left-behind", pid: deadPid(), started: "" }),
    )
    mkdirSync(join(directory, "clearing"))
    writeFileSync(join(directory, "clearing", "a-door-file.json"), "")
    // Young, it may be one being written, and holds the folder.
    expect(take(directory).taken).toBe(false)
    // Old, it is left.
    const later = () => Date.now() + 60_000
    take(directory, { now: later })
    expect(take(directory, { now: later }).taken).toBe(true)
  })

  test("one that is killed between writing its file and linking it leaves nothing behind for long", async () => {
    const directory = folder()
    const child = Bun.spawn(
      [
        "bun",
        "-e",
        `const { takeSlot } = await import(${JSON.stringify(MODULE)})
         takeSlot({ pause: (at) => { if (at === "linking") process.kill(process.pid, "SIGKILL") } })`,
      ],
      { env: environment(directory), stdout: "pipe", stderr: "inherit" },
    )
    await child.exited
    expect(child.signalCode).toBe("SIGKILL")
    expect(
      readdirSync(directory).some((name) => name.endsWith(".writing")),
    ).toBe(true)
    const next = take(directory)
    expect(next.taken).toBe(true)
    expect(readdirSync(directory)).toEqual(["slot-0.json"])
  })

  test("a run whose holder is killed still holds the slot while the run it started goes on", async () => {
    const directory = folder()
    // As \`bun run check\` holds the slot and runs vitest, which goes through on it.
    const inner = `const { holdTestSlot } = await import(${JSON.stringify(MODULE)})
      await holdTestSlot("the inner run")
      console.log("inner holds")
      await new Promise((done) => setTimeout(done, 60000))`
    const outer = Bun.spawn(
      [
        "bun",
        "-e",
        `const { holdTestSlot } = await import(${JSON.stringify(MODULE)})
         await holdTestSlot("the outer run")
         const inner = Bun.spawn(["bun", "-e", ${JSON.stringify(inner)}], { env: { ...process.env }, stdout: "inherit" })
         console.log("inner " + inner.pid)
         await new Promise((done) => setTimeout(done, 60000))`,
      ],
      { env: environment(directory), stdout: "pipe", stderr: "inherit" },
    )
    started.push(outer)
    const next = lines(outer)
    const innerPid = Number((await next()).replace("inner ", ""))
    started.push({
      kill: (signal) => {
        try {
          process.kill(innerPid, signal)
        } catch {}
      },
    })
    expect(await next()).toBe("inner holds")
    outer.kill("SIGTERM")
    await outer.exited

    const asked = take(directory)
    expect(asked.taken ? "taken" : asked.holders.map((h) => h.pid)).toEqual([
      innerPid,
    ])
    process.kill(innerPid, "SIGKILL")
    await Bun.sleep(300)
    expect(take(directory).taken).toBe(true)
    expect(readdirSync(directory)).toEqual(["slot-0.json"])
  })

  test("without ps, a holder that runs still holds, and one that is dead does not", async () => {
    const directory = folder()
    const mine = take(directory)
    if (!mine.taken) throw new Error("refused")
    const ask = async () => {
      const child = Bun.spawn(
        [
          process.execPath,
          "-e",
          `const { takeSlot } = await import(${JSON.stringify(MODULE)}); console.log(takeSlot().taken ? "took" : "refused")`,
        ],
        {
          // No folder on the PATH, so ps cannot be started.
          env: { ...environment(directory), PATH: "/nowhere" },
          stdout: "pipe",
          stderr: "pipe",
        },
      )
      return (await ended(child as ReturnType<typeof other>)).out
    }
    expect(await ask()).toBe("refused")
    mine.release()
    writeFileSync(
      join(directory, "slot-0.json"),
      JSON.stringify({ id: "left-behind", pid: deadPid(), started: "" }),
    )
    expect(await ask()).toBe("took")
  })
})

describe("who holds", () => {
  const written = (directory: string, holder: Partial<Holder>) =>
    writeFileSync(
      join(directory, "slot-0.json"),
      JSON.stringify({ id: "another", started: "", ...holder }),
    )

  test("a process of another user holds it, and so does one that wrote no start time", () => {
    const directory = folder()
    // Pid 1 is always there, and is not ours to signal unless we are root.
    written(directory, { pid: 1 })
    expect(take(directory).taken).toBe(false)
  })

  test("a holder that was killed and that its parent has not waited for does not hold it", async () => {
    const directory = folder()
    // The parent becomes `sleep`, which never waits for its child.
    const parent = Bun.spawn(
      [
        "sh",
        "-c",
        `bun -e 'const { takeSlot } = await import(${JSON.stringify(MODULE)}); console.log(takeSlot().taken ? "took" : "refused"); await new Promise((done) => setTimeout(done, 60000))' & exec sleep 30`,
      ],
      {
        env: {
          PATH: process.env.PATH ?? "",
          HOME: process.env.HOME ?? "",
          LOTEK_TEST_SLOT_DIR: directory,
        },
        stdout: "pipe",
      },
    )
    started.push(parent)
    const said = await parent.stdout.getReader().read()
    expect(new TextDecoder().decode(said.value).trim()).toBe("took")
    const holder = JSON.parse(
      readFileSync(join(directory, "slot-0.json"), "utf8"),
    ) as Holder
    process.kill(holder.pid, "SIGKILL")
    await Bun.sleep(300)
    expect(take(directory).taken).toBe(true)
  })

  test("giving it back leaves a file that has become another holder's", () => {
    const directory = folder()
    const first = take(directory)
    if (!first.taken) throw new Error("refused")
    written(directory, { pid: process.pid })
    first.release()
    expect(readdirSync(directory)).toEqual(["slot-0.json"])
  })
})

describe("what is written in the environment", () => {
  test("a blank or a word for a number is an error, not no limit", () => {
    for (const value of [" ", "two", "1.5", "-1"])
      expect(() =>
        takeSlot({ directory: folder(), env: { LOTEK_TEST_SLOTS: value } }),
      ).toThrow("LOTEK_TEST_SLOTS")
    for (const value of [" ", "soon", "-1"])
      expect(
        waitForSlot({
          directory: folder(),
          env: { LOTEK_TEST_SLOT_WAIT: value },
        }),
      ).rejects.toThrow("LOTEK_TEST_SLOT_WAIT")
  })

  test("CI=false is not CI", () => {
    for (const value of ["false", "0"]) {
      const directory = folder()
      expect(take(directory, { env: { CI: value } }).taken).toBe(true)
      expect(readdirSync(directory)).toEqual(["slot-0.json"])
    }
  })

  test("LOTEK_TEST_SLOT_DIR set and empty is as not set", async () => {
    const home = folder()
    const child = Bun.spawn(
      [
        "bun",
        "-e",
        `const { takeSlot } = await import(${JSON.stringify(MODULE)}); console.log(takeSlot().taken)`,
      ],
      {
        env: {
          PATH: process.env.PATH ?? "",
          HOME: home,
          LOTEK_TEST_SLOT_DIR: "",
        },
        stdout: "pipe",
        stderr: "pipe",
      },
    )
    expect((await new Response(child.stdout).text()).trim()).toBe("true")
  })

  test("a folder that cannot be made is said in words, with the way out", () => {
    const directory = folder()
    writeFileSync(join(directory, "a-file"), "")
    expect(() =>
      takeSlot({ directory: join(directory, "a-file", "slots"), env: {} }),
    ).toThrow("LOTEK_TEST_SLOT_DIR")
  })
})

describe("a run inside a run", () => {
  test("goes through on the slot of the run that started it, and does not give it back", async () => {
    const directory = folder()
    const outer = take(directory)
    if (!outer.taken) throw new Error("the outer run was refused")

    const inner = await ended(
      other(directory, { env: { LOTEK_TEST_SLOT: outer.id } }),
    )
    expect(inner.out).toBe("inherited")
    expect(take(directory).taken).toBe(false)
  })

  test("is refused when the run that started it no longer holds the slot", async () => {
    const directory = folder()
    take(directory)
    const inner = await ended(
      other(directory, { env: { LOTEK_TEST_SLOT: "an-older-run" } }),
    )
    expect(inner.out).toBe(`refused ${process.pid}`)
  })

  test("the holder that asks again, as vitest's setup does, goes through and writes nothing more", () => {
    const directory = folder()
    const env: Record<string, string | undefined> = {}
    const outer = take(directory, { env })
    const again = take(directory, { env })
    expect(outer.taken && again.taken && again.inherited).toBe(true)
    expect(readdirSync(directory)).toEqual(["slot-0.json"])
  })

  test("the holder puts its slot in the environment, for what it starts", () => {
    const directory = folder()
    const env: Record<string, string | undefined> = {}
    const outer = take(directory, { env })
    if (!outer.taken) throw new Error("refused")
    expect(env.LOTEK_TEST_SLOT).toBe(outer.id)
    outer.release()
    expect(env.LOTEK_TEST_SLOT).toBeUndefined()
  })
})

describe("what a holder must do for the run it starts", () => {
  // If this one fails, Bun has begun to pass the changed environment on, and
  // the `env` written out in `documentation/scripts/test-docs.ts` can go.
  test("Bun.spawn without env does not carry what was put in the environment, and with process.env it does", () => {
    // A variable of this test's own: inside `bun run check` the slot is in
    // the environment this process started with.
    process.env.LOTEK_TEST_SLOT_ASKED = "since the start"
    try {
      const says = (options: { env?: Record<string, string | undefined> }) =>
        Bun.spawnSync(["sh", "-c", "echo $LOTEK_TEST_SLOT_ASKED"], options)
          .stdout.toString()
          .trim()
      expect(says({ env: { ...process.env } })).toBe("since the start")
      expect(says({})).toBe("")
    } finally {
      delete process.env.LOTEK_TEST_SLOT_ASKED
    }
  })

  test("with two slots, a run inside a run goes through on its holder's slot and takes no second one", async () => {
    const directory = folder()
    const env = () => ({ LOTEK_TEST_SLOTS: "2" })
    const before = take(directory, { env: env() })
    const outer = take(directory, { env: env() })
    if (!before.taken || !outer.taken) throw new Error("refused")
    // The run before is done, and the first slot is free.
    before.release()
    const inner = await ended(
      other(directory, {
        env: { LOTEK_TEST_SLOTS: "2", LOTEK_TEST_SLOT: outer.id },
      }),
    )
    expect(inner.out).toBe("inherited")
  })
})

describe("more or fewer slots", () => {
  test("LOTEK_TEST_SLOTS=2 lets two in and refuses the third", () => {
    const directory = folder()
    const env = () => ({ LOTEK_TEST_SLOTS: "2" })
    expect(take(directory, { env: env() }).taken).toBe(true)
    expect(take(directory, { env: env() }).taken).toBe(true)
    const third = take(directory, { env: env() })
    expect(third.taken).toBe(false)
    if (!third.taken) expect(third.holders).toHaveLength(2)
  })

  test("in CI, and with LOTEK_TEST_SLOTS=0, nothing is taken and nothing written", () => {
    for (const env of [{ CI: "true" }, { LOTEK_TEST_SLOTS: "0" }]) {
      const directory = folder()
      expect(take(directory, { env }).taken).toBe(true)
      expect(take(directory, { env }).taken).toBe(true)
      expect(readdirSync(directory)).toEqual([])
    }
  })
})

describe("waiting", () => {
  test("says who it waits for, and gets the slot when it is free", async () => {
    const directory = folder()
    const first = take(directory, { what: "the model tests" })
    if (!first.taken) throw new Error("refused")
    const said: string[] = []
    setTimeout(first.release, 150)
    const second = await waitForSlot({
      directory,
      env: {},
      pollMs: 20,
      say: (line) => said.push(line),
    })
    releases.push(second.release)
    expect(said).toHaveLength(1)
    expect(said[0]).toContain(`pid ${process.pid}`)
    expect(said[0]).toContain("the model tests")
    expect(said[0]).toContain(process.cwd())
  })

  test("says it again while it waits", async () => {
    const directory = folder()
    const first = take(directory)
    if (!first.taken) throw new Error("refused")
    const said: string[] = []
    setTimeout(first.release, 300)
    const second = await waitForSlot({
      directory,
      env: {},
      pollMs: 20,
      againMs: 100,
      say: (line) => said.push(line),
    })
    releases.push(second.release)
    expect(said.length).toBeGreaterThanOrEqual(2)
    expect(said.length).toBeLessThanOrEqual(4)
  })

  test("says nothing when the slot is free", async () => {
    const said: string[] = []
    const got = await waitForSlot({
      directory: folder(),
      env: {},
      say: (line) => said.push(line),
    })
    releases.push(got.release)
    expect(said).toEqual([])
  })

  test("gives up at the deadline, with the holder in the message", async () => {
    const directory = folder()
    take(directory)
    const waiting = waitForSlot({
      directory,
      env: { LOTEK_TEST_SLOT_WAIT: "0.1" },
      pollMs: 20,
      say: () => {},
    })
    await expect(waiting).rejects.toBeInstanceOf(SlotTimeout)
    await expect(waiting).rejects.toThrow(`pid ${process.pid}`)
  })

  test("a script that gives up exits with a code of its own, not as a failed test", async () => {
    const directory = folder()
    take(directory)
    const gaveUp = await ended(
      other(directory, { wait: true, env: { LOTEK_TEST_SLOT_WAIT: "0.3" } }),
    )
    expect(gaveUp.code).toBe(SLOT_TIMEOUT)
    expect(SLOT_TIMEOUT).not.toBe(1)
    expect(gaveUp.out).toBe("")
    expect(gaveUp.err).toContain(`pid ${process.pid}`)
  })
})

describe("the scripts", () => {
  /** Where the slot is asked for, for a file that does not ask itself. */
  const STARTED_BY: Record<string, string> = {
    "interfaces/scripts/accessibility/atspi.ts":
      "interfaces/scripts/check-accessibility-tree.ts",
    "interfaces/scripts/accessibility/ax.ts":
      "interfaces/scripts/check-accessibility-safari.ts",
    // Runs the vitest command it is given, and vitest asks in its setup.
    "interfaces/scripts/affected.ts": "interfaces/scripts/test-slot-setup.ts",
  }
  /** Playwright, a container with browsers, Safari, or a vitest of its own. */
  const LAUNCH = /\.launch(PersistentContext|Server)?\(/g
  const STARTS = new RegExp(
    [
      LAUNCH.source,
      /Bun\.which\("(podman|docker)"\)|\b(podman|docker) run\b/.source,
      /\["safaridriver"/.source,
      /\b(bunx|npx) vitest\b|"(bunx|npx)", "vitest"|startVitest\(/.source,
    ].join("|"),
  )
  /** A call that runs, not the name in a comment. */
  const ASKS = /^\s*(return )?(const \w+ = )?await holdTestSlot\(/gm
  const root = join(import.meta.dir, "../..")
  const starts = (text: string) => STARTS.test(text)
  /**
   * One call for each place a browser is launched, so a second function
   * that launches one needs its own. This reads the text: it does not know
   * whether the call comes first, or runs.
   */
  const asks = (text: string) =>
    (text.match(ASKS)?.length ?? 0) >=
    Math.max(1, text.match(LAUNCH)?.length ?? 0)

  test("every script that starts a browser asks for the slot first", () => {
    const tracked = Bun.spawnSync(
      ["git", "ls-files", "*.ts", "*.mts", "*.mjs", "*.js"],
      { cwd: root },
    )
      .stdout.toString()
      .split("\n")
      .filter((file) => file !== "" && !file.endsWith(".test.ts"))
    // Against a number from elsewhere, so a listing that failed is seen.
    expect(tracked.length).toBeGreaterThan(300)

    const starters: string[] = []
    const without: string[] = []
    for (const file of tracked) {
      if (!starts(readFileSync(join(root, file), "utf8"))) continue
      starters.push(file)
      const holder = STARTED_BY[file] ?? file
      if (!asks(readFileSync(join(root, holder), "utf8"))) without.push(file)
    }
    expect(without).toEqual([])
    expect(starters.length).toBeGreaterThanOrEqual(
      Object.keys(STARTED_BY).length + 6,
    )
    for (const file of Object.keys(STARTED_BY)) expect(starters).toContain(file)
  })

  test("every vitest configuration has the global setup, and the setup leaves the slot to the end of the process", async () => {
    const configs = readdirSync(join(root, "interfaces")).filter((name) =>
      /^vitest.*\.config\.ts$/.test(name),
    )
    expect(configs).toContain("vitest.config.ts")
    expect(configs.length).toBeGreaterThanOrEqual(3)
    for (const name of configs) {
      const text = readFileSync(join(root, "interfaces", name), "utf8")
      const has =
        name === "vitest.config.ts"
          ? /globalSetup: \["\.\/scripts\/test-slot-setup\.ts"\]/.test(text)
          : /import base from "\.\/vitest\.config"/.test(text) &&
            /\.\.\.base\.test,/.test(text) &&
            !/globalSetup/.test(text)
      expect(has ? "has it" : name).toBe("has it")
    }
    // Vitest runs what the setup returns before it closes its browsers, so
    // a function returned here would give the slot back too early.
    const setup = (await import("./test-slot-setup")).default
    const env = process.env.LOTEK_TEST_SLOTS
    process.env.LOTEK_TEST_SLOTS = "0"
    try {
      expect(await setup()).toBeUndefined()
    } finally {
      if (env === undefined) delete process.env.LOTEK_TEST_SLOTS
      else process.env.LOTEK_TEST_SLOTS = env
    }
  })

  test("and the test sees the ways a new script could start one", () => {
    for (const text of [
      "const browser = await chromium.launch()",
      "const browser = await engine\n    .launch()",
      "const context = await chromium.launchPersistentContext(folder)",
      'const engine = Bun.which("docker")',
      'Bun.spawn(["bunx", "vitest", "--config", "vitest.other.config.ts"])',
      'const driver = Bun.spawn(["safaridriver", "-p", String(port)])',
    ])
      expect(starts(text) ? "seen" : text).toBe("seen")
    for (const text of [
      'import { expect } from "vitest"',
      "await client.connect(transport)",
      'const ENGINES = ["podman", "docker"] as const',
      'const DEV = ["vitest", "playwright"]',
    ])
      expect(starts(text) ? text : "not seen").toBe("not seen")
    expect(
      asks(
        'async function a() {\n  await holdTestSlot("a")\n  return chromium.launch()\n}\nasync function b() {\n  return chromium.launch()\n}',
      ),
    ).toBe(false)
    expect(asks("// TODO: await holdTestSlot() here")).toBe(false)
    expect(asks('await holdTestSlot("the share card")')).toBe(true)
    expect(asks('  return await holdTestSlot("vitest")')).toBe(true)
  })
})
