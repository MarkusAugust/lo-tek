import { describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  applyAccepted,
  gate,
  hasBreakingEntry,
  mayAccept,
  printed,
  unmatchedAnywhere,
} from "./promise.js"
import { compareCases, flattenResult, uncovered } from "./promise-cases.js"
import { compareNames, layersIn, type Names } from "./promise-names.js"
import {
  differencesFromTag,
  releaseTag,
  stableMessage,
} from "./promise-record.js"
import { checkManifest, notUsed } from "./promise-schemas.js"

const BREAKING = `## Unreleased

### Breaking

- **\`lt.button()\` writes \`data-variant="quiet"\`.** What to do: …

## 0.51.0 (2026-12-01)
`

describe("the gate on accepted breaks", () => {
  test("a version before 1.0.0 and a candidate of a new major version may accept", () => {
    for (const v of ["0.52.0", "1.0.0-rc.1", "1.0.0-rc.2", "2.0.0-rc.1"])
      expect(mayAccept(v)).toBe(true)
  })

  test("1.0.0 itself, a minor, a patch and a candidate of a minor may not", () => {
    for (const v of [
      "1.0.0",
      "1.1.0",
      "1.0.1",
      "1.1.0-rc.1",
      "2.0.0",
      "nonsense",
    ])
      expect(mayAccept(v)).toBe(false)
  })

  test("a Breaking entry under Unreleased is found, and one under a release is not", () => {
    expect(hasBreakingEntry(BREAKING)).toBe(true)
    expect(
      hasBreakingEntry("## Unreleased\n\n### Breaking\n\n## 0.51.0\n"),
    ).toBe(false)
    expect(
      hasBreakingEntry(
        "## Unreleased\n\n- a fix\n\n## 0.51.0\n\n### Breaking\n\n- old\n",
      ),
    ).toBe(false)
  })

  test("an empty list passes whatever the version", () => {
    expect(gate([], "1.1.0", "")).toEqual([])
  })

  test("an accepted break at 1.0.0-rc.2 with a Breaking entry passes, at 1.1.0 it fails", () => {
    const accepted = [
      { fault: "promise › ts › released/ts/a.ts:1: x", reason: "why" },
    ]
    expect(gate(accepted, "1.0.0-rc.2", BREAKING)).toEqual([])
    expect(gate(accepted, "1.1.0", BREAKING)).toHaveLength(1)
    expect(
      gate(accepted, "1.0.0-rc.2", "## Unreleased\n\n- a fix\n"),
    ).toHaveLength(1)
  })
})

describe("accepting faults", () => {
  const fault =
    "promise › names › classes › lt-button › data-variant › ghost: was released, is gone"

  test("an accepted fault is taken away, by its exact text or as printed", () => {
    expect(applyAccepted([fault], [{ fault, reason: "r" }])).toEqual({
      faults: [],
      matched: [fault],
    })
    expect(
      applyAccepted([fault], [{ fault: printed(fault), reason: "r" }]).faults,
    ).toEqual([])
  })

  test("an entry of this side that matches nothing is a fault, one of another side is left to it", () => {
    const own = applyAccepted([], [{ fault, reason: "r" }])
    expect(own.faults).toEqual([
      `promise › accepted › ${fault}: matches nothing`,
    ])
    const other =
      "promise › kotlin › released/jvm/kotlin/A.kt:3: unresolved reference"
    expect(applyAccepted([], [{ fault: other, reason: "r" }]).faults).toEqual(
      [],
    )
    expect(unmatchedAnywhere([{ fault: other, reason: "r" }], [])).toHaveLength(
      1,
    )
    expect(unmatchedAnywhere([{ fault: other, reason: "r" }], [other])).toEqual(
      [],
    )
  })
})

describe("the cases", () => {
  test("a result is flattened to one value per attribute", () => {
    expect([
      ...flattenResult({
        host: { class: "a", hidden: true },
        tabs: [{ id: "x" }],
      }),
    ]).toEqual([
      ["host.class", '"a"'],
      ["host.hidden", "true"],
      ["tabs[0].id", '"x"'],
    ])
  })

  test("another value, one attribute less and one more are faults, another order is not", () => {
    const cases = [
      {
        builder: "b",
        options: { v: "x" },
        expected: { class: "lt-b", "data-v": "x" },
      },
    ]
    const lt = (result: unknown) => ({ b: () => result })
    expect(
      compareCases(cases, lt({ "data-v": "x", class: "lt-b" })).faults,
    ).toEqual([])
    expect(
      compareCases(cases, lt({ class: "lt-b", "data-v": "y" })).faults,
    ).toEqual(['promise › cases › b({"v":"x"}): data-v was "x", is "y"'])
    expect(compareCases(cases, lt({ class: "lt-b" })).faults).toEqual([
      'promise › cases › b({"v":"x"}): data-v was "x", is missing',
    ])
    expect(
      compareCases(cases, lt({ class: "lt-b", "data-v": "x", role: "list" }))
        .faults,
    ).toEqual(['promise › cases › b({"v":"x"}): role is new, "list"'])
  })

  test("a value of an option that no case passes is named", () => {
    const builders = [
      {
        name: "b",
        options: [{ name: "v", type: { kind: "values", values: ["x", "y"] } }],
      },
    ]
    expect(
      uncovered(builders, [
        { builder: "b", options: { v: "x" }, expected: {} },
      ]),
    ).toEqual(['b({ v: "y" })'])
  })
})

describe("the lists", () => {
  const names = (over: Partial<Names> = {}): Names => ({
    exports: ["./badge"],
    elements: {},
    classes: {
      "lt-button": {
        tags: ["button"],
        attributes: {
          "data-variant": { values: ["ghost", "primary"], default: "primary" },
        },
        flags: [],
        parts: [],
      },
    },
    attributes: {},
    builders: {},
    variables: ["--lt-button-radius"],
    layers: ["lotek"],
    symbols: ["lotek.managed"],
    ...over,
  })
  const css = new Set(["--lt-button-radius"])

  test("what is gone and a default that changed are faults, what is new is not", () => {
    expect(
      compareNames(names(), names({ exports: ["./badge", "./new"] }), css),
    ).toEqual([])
    expect(compareNames(names(), names({ exports: [] }), css)).toEqual([
      "promise › names › exports › ./badge: was released, is gone",
    ])
    const secondary = names({
      classes: {
        "lt-button": {
          tags: ["button"],
          attributes: {
            "data-variant": { values: ["ghost", "primary"], default: "ghost" },
          },
          flags: [],
          parts: [],
        },
      },
    })
    expect(compareNames(names(), secondary, css)).toEqual([
      'promise › names › classes › lt-button › data-variant: default was "primary", is "ghost"',
    ])
  })

  test("a released variable no longer in the built CSS is a fault", () => {
    expect(compareNames(names(), names(), new Set())).toEqual([
      "promise › names › variables › --lt-button-radius: was released, is not in the built CSS",
    ])
  })

  test("layers are read from statements and blocks, not from comments", () => {
    expect(
      layersIn("/* @layer nope; */ @layer a, b; @layer c { x {} }"),
    ).toEqual(["a", "b", "c"])
  })
})

describe("the recipes", () => {
  test("a property, a type and a const no recipe uses are named", () => {
    const schema = {
      type: "object",
      properties: {
        weight: { type: ["string", "number"] },
        radius: { anyOf: [{ type: "string" }, { type: "number", const: 0 }] },
      },
    }
    expect(notUsed(schema, [{ weight: "400" }])).toEqual([
      "/weight as number",
      "/radius",
      "/radius = 0",
    ])
    expect(
      notUsed(schema, [{ weight: "400" }, { weight: 400, radius: 0 }]),
    ).toEqual([])
  })
})

describe("the manifest", () => {
  const schema = {
    type: "object",
    required: ["builders"],
    properties: {
      builders: {
        type: "array",
        items: {
          type: "object",
          required: ["name"],
          properties: {
            name: { type: "string" },
            anatomy: { type: "object", required: ["nodes"] },
          },
        },
      },
    },
  }

  test("a field the released schema requires, gone, is a fault", () => {
    expect(checkManifest(schema, { builders: [{}] })).toEqual([
      "promise › schemas › manifest: /builders/0 must have required property 'name': name",
    ])
  })

  test("a builder's anatomy, outside the promise, is not read", () => {
    expect(
      checkManifest(schema, { builders: [{ name: "b", anatomy: {} }] }),
    ).toEqual([])
  })
})

describe("the fault lines of the consumer", () => {
  test("say the package by its name, not by where it was checked out", () => {
    const dir = "/home/ci/work/lo-tek/interfaces"
    expect(
      stableMessage(
        `Property 'x' does not exist on type 'typeof import("${dir}/dist/tokens/theme-check")'.`,
        dir,
      ),
    ).toBe(
      `Property 'x' does not exist on type 'typeof import("@lo-tek/interfaces/dist/tokens/theme-check")'.`,
    )
    expect(
      stableMessage(
        `typeof import("C:/work/interfaces/dist/a")`,
        "C:\\work\\interfaces",
      ),
    ).toBe(`typeof import("@lo-tek/interfaces/dist/a")`)
  })
})

describe("a fault of the record", () => {
  test("cannot be accepted, and the entry is a fault of its own", () => {
    const fault =
      "promise › record › released/names.json: is not what the code writes"
    const result = applyAccepted([fault], [{ fault, reason: "smuggled" }])
    expect(result.faults).toEqual([
      fault,
      `promise › accepted › ${fault}: a fault of the record cannot be accepted; write the record again with prepare-version`,
    ])
  })
})

describe("the record against its tag", () => {
  const sh = (cwd: string, ...args: string[]) => {
    const r = Bun.spawnSync(args, { cwd, stderr: "pipe" })
    if (r.exitCode !== 0) throw new Error(`${args.join(" ")}: ${r.stderr}`)
  }
  const repository = () => {
    const root = mkdtempSync(join(tmpdir(), "lotek-promise-tag-"))
    const origin = mkdtempSync(join(tmpdir(), "lotek-promise-origin-"))
    sh(origin, "git", "init", "-q", "--bare")
    sh(root, "git", "init", "-q", "-b", "master")
    sh(root, "git", "remote", "add", "origin", origin)
    mkdirSync(join(root, "released"))
    writeFileSync(join(root, "released/version"), "1.0.0\n")
    writeFileSync(join(root, "released/names.json"), "{}\n")
    sh(root, "git", "add", "-A")
    sh(
      root,
      "git",
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@localhost",
      "commit",
      "-qm",
      "r",
    )
    return {
      root,
      paths: {
        root,
        packageDir: join(root, "interfaces"),
        released: join(root, "released"),
      },
    }
  }

  test("before the tag exists on origin, the release is untagged", () => {
    const { root } = repository()
    expect(releaseTag(root, "1.0.0")).toBe("untagged")
  })

  test("after the tag, the record must be what the tag has", () => {
    const { root, paths } = repository()
    sh(root, "git", "tag", "v1.0.0")
    expect(releaseTag(root, "1.0.0")).toBe("tagged")
    expect(differencesFromTag(paths, "1.0.0")).toEqual([])
    writeFileSync(join(root, "released/names.json"), "{ }\n")
    writeFileSync(join(root, "released/extra.json"), "[]\n")
    expect(differencesFromTag(paths, "1.0.0")).toEqual([
      "promise › record › released/names.json: is not what v1.0.0 has",
      "promise › record › released/extra.json: is not in v1.0.0",
    ])
  })

  test("after the tag, an accepted break is not an edit of the record", () => {
    const { root, paths } = repository()
    writeFileSync(join(root, "released/accepted.json"), "[]\n")
    sh(root, "git", "add", "-A")
    sh(
      root,
      "git",
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@localhost",
      "commit",
      "-qm",
      "a",
    )
    sh(root, "git", "tag", "v1.0.0")
    writeFileSync(
      join(root, "released/accepted.json"),
      '[{ "fault": "promise › names › exports › ./badge: was released, is gone", "reason": "r" }]\n',
    )
    expect(differencesFromTag(paths, "1.0.0")).toEqual([])
  })

  test("outside a repository, git cannot say", () => {
    expect(
      releaseTag(mkdtempSync(join(tmpdir(), "lotek-promise-none-")), "1.0.0"),
    ).toBe("unknown")
  })
})
