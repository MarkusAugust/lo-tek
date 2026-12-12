/**
 * That `diagnoseMarkup`, `diagnosePage` and `diagnoseRendered` check against
 * the manifest they are given, as `Lotek` in Kotlin does
 * (`kotlin/src/test/kotlin/no/lotek/ManifestTest.kt`), and against the
 * package's otherwise. A project that has taken over components wrote its
 * own manifest with `lotek manifest`, and a test in TypeScript could not use
 * it: every class of its own was reported.
 *
 * Run with: bun test ./scripts/, or as part of `bun run build`.
 */

import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import {
  diagnoseMarkup,
  diagnosePage,
  diagnoseRendered,
} from "../src/diagnostics/index.js"

const PACKAGE = fileURLToPath(new URL("..", import.meta.url))
const MANIFEST = readFileSync(`${PACKAGE}manifest/manifest.json`, "utf8")

/** The manifest with `lt-card` replaced by `lt-kort`. */
const takenOver = MANIFEST.replace('"lt-card": {', '"lt-kort": {')
const kort = `<div class="lt-kort">x</div>`
const rules = (found: { rule: string }[]) => found.map((f) => f.rule)

test("the takeover is a manifest of its own", () => {
  expect(takenOver).not.toBe(MANIFEST)
})

test("checks against the manifest it is given", async () => {
  expect(rules(diagnoseMarkup(kort))).toEqual(["unknown-class"])
  expect(rules(diagnoseMarkup(kort, { manifest: takenOver }))).toEqual([])
  expect(
    rules(
      diagnoseMarkup(`<div class="lt-card">x</div>`, { manifest: takenOver }),
    ),
  ).toEqual(["unknown-class"])
  expect(rules(diagnosePage(kort, { manifest: takenOver }))).toEqual([])
  expect(rules(diagnoseMarkup(kort, { css: [], manifest: takenOver }))).toEqual(
    ["unstyled-class"],
  )
  const page = {
    evaluate: async <T>() =>
      ({
        html: `<!DOCTYPE html><html><body>${kort}</body></html>`,
        css: [".lt-kort { }"],
      }) as T,
  }
  expect(rules(await diagnoseRendered(page))).toContain("unknown-class")
  expect(rules(await diagnoseRendered(page, { manifest: takenOver }))).toEqual(
    [],
  )
})

test("the package manifest applies again without one", () => {
  expect(rules(diagnoseMarkup(kort, { manifest: takenOver }))).toEqual([])
  expect(rules(diagnoseMarkup(kort))).toEqual(["unknown-class"])
  expect(rules(diagnosePage(kort))).toEqual(["unknown-class"])
})

test("a manifest the core cannot read throws, and the package manifest applies after", () => {
  expect(rules(diagnoseMarkup(kort, { manifest: takenOver }))).toEqual([])
  expect(() => diagnoseMarkup(kort, { manifest: "{}" })).toThrow()
  expect(rules(diagnoseMarkup(kort))).toEqual(["unknown-class"])
})
