/**
 * That the theme builder remembers whether "Palette" is folded.
 *
 * The visitor folds the section to have room for the rest, and it stays
 * folded when the page is loaded again; unfolded, it is open again after a
 * reload. The choice is the visitor's, kept by the browser as the choice of
 * appearances is. With storage that refuses, the page works all the same,
 * and the section opens as it does on a first visit.
 *
 * Run with: bun documentation/scripts/check-theme-palette-folded.ts
 * Requires `documentation/dist` to be built.
 */

import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import type { Page } from "playwright"
import { site } from "./site"

const ROOT = fileURLToPath(new URL("../..", import.meta.url))

if (!existsSync(`${ROOT}documentation/dist/theme-builder/index.html`)) {
  console.error(
    "✗ dist/theme-builder/index.html is not built. The site is built with bun run build.",
  )
  process.exit(1)
}

const s = await site({ pages: 1 })
const page = s.page
let points = 0
const expect = (claim: boolean, description: string) => {
  points += 1
  if (!claim) s.fail(description)
}

const SECTION = "details.builder__palettes"
/** Whether "Palette" is open, or null when the page has no such section. */
const open = (on: Page) =>
  on.evaluate(
    (selector) =>
      document.querySelector<HTMLDetailsElement>(selector)?.open ?? null,
    SECTION,
  )
/**
 * What "Palette" settles on: the page folds it from what it remembers when
 * its script has run, so a section still open is looked at again for a
 * while before it counts.
 */
async function settled(on: Page, expected: boolean) {
  let state = await open(on)
  for (let attempt = 0; attempt < 20 && state !== expected; attempt++) {
    await on.waitForTimeout(100)
    state = await open(on)
  }
  // And it stays so: nothing later in the page's script changes it back.
  await on.waitForTimeout(300)
  return open(on)
}
const toggle = (on: Page) => on.locator(`${SECTION} > summary`).click()

const code = await s.run(async () => {
  await s.open("/theme-builder/")
  expect(
    (await open(page)) === true,
    `on a first visit "Palette" is ${JSON.stringify(await open(page))}, not open`,
  )

  // Folded, and the page loaded again.
  await toggle(page)
  expect(
    (await settled(page, false)) === false,
    'a click on "Palette" did not fold it',
  )
  await s.open("/theme-builder/")
  expect(
    (await settled(page, false)) === false,
    `after a reload "Palette" is open again, though it was folded`,
  )

  // Unfolded, and the page loaded again.
  await toggle(page)
  expect(
    (await settled(page, true)) === true,
    'a click on the folded "Palette" did not open it',
  )
  await s.open("/theme-builder/")
  expect(
    (await settled(page, true)) === true,
    `after a reload "Palette" is folded, though it was open`,
  )

  /*
   * Storage that refuses, as in a private window with site data blocked:
   * reading `localStorage` throws. The page still works, "Palette" is open
   * as on a first visit, and it folds and opens on a click.
   */
  const origin = new URL(page.url()).origin
  const browser = page.context().browser()
  if (!browser) throw new Error("the page has no browser")
  const context = await browser.newContext()
  try {
    await context.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("The storage is refused.", "SecurityError")
        },
      })
    })
    const without = await context.newPage()
    const faults: string[] = []
    without.on("pageerror", (error) => faults.push(error.message))
    await without.goto(`${origin}/theme-builder/`, { waitUntil: "networkidle" })
    expect(
      (await settled(without, true)) === true,
      `with storage refused "Palette" is ${JSON.stringify(await open(without))}, not open`,
    )
    await toggle(without)
    expect(
      (await settled(without, false)) === false,
      'with storage refused a click on "Palette" did not fold it',
    )
    await toggle(without)
    expect(
      (await settled(without, true)) === true,
      'with storage refused a click on the folded "Palette" did not open it',
    )
    expect(
      faults.length === 0,
      `with storage refused the page threw: ${faults.join("; ")}`,
    )
  } finally {
    await context.close()
  }
})

if (code !== 0) process.exit(code)
if (points !== 9) {
  console.error(
    `✗ The check made ${points} of 9 points. It has not looked at what it should.`,
  )
  process.exit(1)
}
console.log(
  '✓ The theme builder remembers whether "Palette" is folded over a reload, both ways, and works with storage refused, with "Palette" open.',
)
