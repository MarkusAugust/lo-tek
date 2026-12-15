/**
 * Checks that the items of a grid on a documentation page line up: in one
 * row, the items start at the same top, and the items stretched to the row
 * also end at the same bottom.
 *
 * The site spaces out a list in the text with a top margin on every item
 * after the first (`global.css`, `.sl-markdown-content li + li`), and
 * Starlight has rules of its own like it. In a grid that margin moves an
 * item down inside its row, and the stretch then makes it shorter by as
 * much. On `/components/` the first card of each group was 8 pixels taller
 * than the others in its row, since it was the only one without the margin.
 * Nothing else tells: the cards are inside the screen, and every one of them
 * is readable. The rules are in layers, so `margin: 0` on the items in the
 * page's own CSS wins. `not-content` on the grid would do it too, but it
 * also takes the site's link colour from the links in it.
 *
 * The top is compared also where the items are not stretched: with
 * `align-items: start` the margin still moves every card but the first down.
 *
 * Only grids in Starlight's content are asked, not the previews in their
 * shadow roots, which show a component and do not get the site's CSS.
 *
 * Run with: bun run test:docs (build first)
 */

import type { Page } from "playwright"
import { everyPage, readCount } from "./site"

/**
 * A page with grids in its content, each with a row of several items, so a
 * run that compared no row is not green.
 */
const KNOWN = { path: "/components/", grids: 3 }

/**
 * Three cards in a row on `/components/`, where 1280 gives two. A grid with
 * more columns in a wider window is asked with more items in a row.
 */
const WIDTH = 1600

let rowsCompared = 0
let knownGrids = 0

async function unevenRows(page: Page, path: string): Promise<string[]> {
  const result = await page.evaluate(() => {
    const faults: string[] = []
    let compared = 0
    let gridsCompared = 0
    const name = (element: HTMLElement) => {
      const className = element.className.toString().split(" ")[0]
      const text = (element.textContent ?? "").trim().slice(0, 30)
      return `${element.tagName.toLowerCase()}${className ? `.${className}` : ""}${text ? ` ("${text}")` : ""}`
    }
    for (const grid of document.querySelectorAll<HTMLElement>(
      ".sl-markdown-content *",
    )) {
      const style = getComputedStyle(grid)
      if (style.display !== "grid" && style.display !== "inline-grid") continue
      // The rows, by where each item's margin box starts: that is the top of
      // its grid area, whatever margin the item itself has.
      type Item = { item: HTMLElement; box: DOMRect; stretched: boolean }
      const rows: { top: number; items: Item[] }[] = []
      for (const item of grid.children) {
        if (!(item instanceof HTMLElement)) continue
        const own = getComputedStyle(item)
        if (own.display === "none") continue
        if (own.position === "absolute" || own.position === "fixed") continue
        const align =
          own.alignSelf === "auto" ? style.alignItems : own.alignSelf
        const stretched = align === "normal" || align === "stretch"
        const atTop =
          stretched || ["start", "flex-start", "self-start"].includes(align)
        // Centred or at the end, the top differs by design.
        if (!atTop) continue
        const box = item.getBoundingClientRect()
        // Within a pixel, since a fraction lands on either side of a whole
        // number, and a rounded key put one card of a row in a row of its own.
        const top = box.top - Number.parseFloat(own.marginTop)
        const row = rows.find((r) => Math.abs(r.top - top) < 1)
        if (row) row.items.push({ item, box, stretched })
        else rows.push({ top, items: [{ item, box, stretched }] })
      }
      let gridHadRow = false
      for (const { items: row } of rows) {
        if (row.length < 2) continue
        const spread = (values: number[]) =>
          values.length < 2 ? 0 : Math.max(...values) - Math.min(...values)
        const uneven =
          spread(row.map((r) => r.box.top)) > 0.5 ||
          spread(row.filter((r) => r.stretched).map((r) => r.box.bottom)) > 0.5
        if (uneven) {
          const boxes = row
            .map(
              (r) =>
                `${name(r.item)} at ${Math.round(r.box.top)}, ${Math.round(r.box.height)} high`,
            )
            .join("; ")
          faults.push(
            `the items of a row in ${name(grid)} do not line up: ${boxes}`,
          )
        }
        // Counted last, once the row has been compared.
        compared++
        gridHadRow = true
      }
      if (gridHadRow) gridsCompared++
    }
    return { faults, compared, gridsCompared }
  })
  rowsCompared += result.compared
  if (path === KNOWN.path) knownGrids = result.gridsCompared
  return result.faults
}

const code = await everyPage({
  parallel: readCount("PAGES_IN_PARALLEL", 8),
  viewport: { width: WIDTH, height: 900 },
  check: unevenRows,
})

// A selector that matched nothing, or rows that were all skipped, would have
// been a green run that compared nothing.
if (code !== 2 && knownGrids !== KNOWN.grids) {
  console.error(
    `  - On ${KNOWN.path} a row was compared in ${knownGrids} grids, where the check says ${KNOWN.grids}. Has the overview changed, or does the check no longer find its rows?`,
  )
  process.exit(2)
}
if (code === 0)
  console.log(`${rowsCompared} rows of grids in the content line up.`)
else if (code === 1)
  console.error(
    "\nA grid in the content has a row whose items do not line up. Give its items margin: 0.",
  )
process.exit(code)
