/**
 * Checks that no table in the documentation is wider than the page on an
 * ordinary laptop or desktop screen.
 *
 * Code in a table cell was kept on one line, so that `<lt-error-summary>`
 * would not break in the middle of the tag. That also kept a whole console
 * message, a list of `var()` or a command on one line, and the longest of
 * them set the width of its column. On `/components/field/` the message
 * `found data-lt-written in the markup it was given` made the first column
 * 449 pixels wide at 1280, and the answers in the second were cut off at the
 * edge. 24 tables on 18 pages scrolled sideways in a window of 1280 pixels,
 * and nothing said so: the scroll container is there for phones, and works.
 *
 * On a phone a table may still scroll, which is what the container is for.
 * 1280 and 1440 are where a reader expects to see the whole table. From
 * 1152 pixels Starlight shows the table of contents on the right, and the
 * content is narrower there than at 1024.
 *
 * Run with: bun run test:docs (build first)
 */

import type { Page } from "playwright"
import { everyPage, readCount } from "./site"

const WIDTHS = [1280, 1440]
const HEIGHT = 900

/*
 * The changelog is history, and stands as it was written. Old tables with
 * three columns of names such as `shape.buttonBorderWidth` are wider than
 * its narrower column, and scroll there.
 */
const HISTORY = "/changelog/"

/** A page with several tables, so a run that measured none is not green. */
const KNOWN = { path: "/components/field/", tables: 6 }

let measured = 0
let knownTables = 0

/*
 * One browser for both widths: the page is opened at the first and the
 * window made wider afterwards. A second browser started after the first in
 * the same Bun process is known to misbehave on Linux (2026-12-04), and the
 * first version of this check, with one `everyPage` per width, was stopped
 * after ten minutes in CI.
 */
async function tablesTooWide(page: Page, path: string): Promise<string[]> {
  if (path === HISTORY) return []
  const faults: string[] = []
  for (const width of WIDTHS) {
    if (page.viewportSize()?.width !== width) {
      await page.setViewportSize({ width, height: HEIGHT })
      // Read back, so a size that did not take is not a green run.
      const inner = await page.evaluate(
        () =>
          new Promise<number>((done) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => done(window.innerWidth)),
            ),
          ),
      )
      if (inner !== width)
        throw new Error(`the window is ${inner} pixels, not ${width}`)
    }
    faults.push(...(await atWidth(page, path, width)))
  }
  // Back to the first width for the next page in this tab.
  await page.setViewportSize({ width: WIDTHS[0], height: HEIGHT })
  return faults
}

async function atWidth(
  page: Page,
  path: string,
  width: number,
): Promise<string[]> {
  const result = await page.evaluate(() => {
    const faults: string[] = []
    const tables = [
      ...document.querySelectorAll<HTMLTableElement>(
        ".sl-markdown-content table",
      ),
    ].filter((table) => !table.closest(".not-content"))
    let count = 0
    for (const table of tables) {
      const box = table.parentElement
      // Every table in the text gets its container from
      // rehype-table-scroll.mjs. One without it is not measured here, and
      // pushes the page itself wider, so it is a fault of its own.
      if (!box?.classList.contains("table-scroll")) {
        faults.push("a table without its scroll container")
        continue
      }
      count += 1
      if (box.scrollWidth <= box.clientWidth) continue
      // The plugin names the container after the heading above it, and
      // MarkdownContent.astro keeps the name on a table that scrolls.
      const name = box.getAttribute("aria-label") ?? "Table"
      const widest = [...table.querySelectorAll<HTMLElement>("code")]
        .map((code) => ({
          width: Math.round(code.getBoundingClientRect().width),
          text: code.textContent ?? "",
        }))
        .sort((a, b) => b.width - a.width)[0]
      faults.push(
        `"${name}" is ${box.scrollWidth} pixels wide in a box of ${box.clientWidth}` +
          (widest
            ? `. Its widest code is ${widest.width} pixels: ${widest.text}`
            : ""),
      )
    }
    return { faults, count }
  })
  measured += result.count
  if (path === KNOWN.path && width === WIDTHS[0]) knownTables = result.count
  return result.faults.map((fault) => `at ${width} pixels, ${fault}`)
}

let code = await everyPage({
  parallel: readCount("PAGES_IN_PARALLEL", 8),
  viewport: { width: WIDTHS[0], height: HEIGHT },
  check: tablesTooWide,
})

console.log(`Measured ${measured} tables in ${WIDTHS.length} widths.`)
if (knownTables !== KNOWN.tables) {
  console.error(
    `  - ${KNOWN.path} has ${KNOWN.tables} tables, and the check measured ${knownTables} there.`,
  )
  code = Math.max(code, 2)
}
if (code === 0)
  console.log(`Every table fits its page at ${WIDTHS.join(" and ")} pixels.`)
else if (code === 1)
  console.error(
    `\nA table is wider than its page at ${WIDTHS.join(" or ")} pixels. Let the code in it break, or write it outside the table.`,
  )
process.exit(code)
