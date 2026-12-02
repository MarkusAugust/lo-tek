/**
 * A copy from `lotek takeover` has its own `lotek-shared.ts`, and the
 * package has its `shared.ts`: two modules. What a set manages must still be
 * read across them, or `lt.setAttributes` and `/react` leave `aria-invalid`
 * on a field that has been corrected. The copy is the same file under
 * the copy's name, in a folder of its own.
 */

import { expect, test } from "bun:test"
import { copyFileSync, mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const SOURCE = new URL("../src/components/css/shared.ts", import.meta.url)
const folder = mkdtempSync(join(tmpdir(), "lotek-copy-"))
copyFileSync(SOURCE, join(folder, "lotek-shared.ts"))
const pkg = await import(SOURCE.href)
const copy = await import(join(folder, "lotek-shared.ts"))

test("the two are separate modules, as a copy and the package are", () => {
  expect(pkg.managedNames).not.toBe(copy.managedNames)
})

test("the package reads what a set from a copy manages", () => {
  const set = copy.attributes({
    class: "app-search",
    "aria-invalid": undefined,
  })
  expect(pkg.managedNames(set)).toEqual(["class", "aria-invalid"])
})

test("a copy builds on a set from the package, as search on input", () => {
  const input = pkg.attributes({
    "data-state": undefined,
    "aria-invalid": undefined,
  })
  const search = copy.attributes({ class: "app-search" }, input)
  expect(pkg.managedNames(search)).toEqual([
    "class",
    "data-state",
    "aria-invalid",
  ])
})

test("a set rewritten by /react is read by a copy", () => {
  const set = { className: "lt-input" }
  pkg.rememberManaged(set, ["className", "aria-invalid"])
  expect(copy.managedNames(set)).toEqual(["className", "aria-invalid"])
})

test("spreading, keys and JSON see the attributes alone", () => {
  const set = copy.attributes({ class: "app-button", disabled: undefined })
  expect(Object.keys(set)).toEqual(["class"])
  expect({ ...set }).toEqual({ class: "app-button" })
  expect(JSON.stringify(set)).toBe('{"class":"app-button"}')
  expect(copy.managedNames({ ...set })).toBeUndefined()
})
