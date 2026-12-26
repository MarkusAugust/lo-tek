/// <reference path="../../../types/css.d.ts" />
/// <reference types="@vitest/browser-playwright" />

import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { cdp, page, server, userEvent } from "vitest/browser"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { attr } from "../../../testing/markup"
import { defineLtSuggestion } from "../../frame/suggestion/lt-suggestion"
import { suggestion } from "../../frame/suggestion/suggestion"
import { table, tableScroll, tableSort, tableSortDirections } from "./table"

import "../../../tokens/tokens.css"
import "./table.css"
import "../checkbox/checkbox.css"
import "../sr-only/sr-only.css"
import "../tooltip/tooltip.css"
import "../../frame/dialog/dialog.css"
import "../../frame/popover/popover.css"
import "../../frame/suggestion/suggestion.css"

describe("lt-table", () => {
  beforeEach(() => {
    mount(`
      <div class="lt-table-scroll" tabindex="0" role="region" aria-label="Appraisal">
        <table class="lt-table" data-variant="striped" id="table">
          <caption>Appraisal LR-2079-0112</caption>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Condition</th>
              <th scope="col" data-align="end">Offer</th>
            </tr>
          </thead>
          <tbody>
            <tr><th scope="row">Smartgun link, left eye</th><td>Removed intact</td><td data-align="end">EB 1,800</td></tr>
            <tr id="second"><th scope="row">Subdermal plating, torso</th><td>Dented</td><td data-align="end">EB 950</td></tr>
          </tbody>
        </table>
      </div>
    `)
  })

  it("marks every other row when striped", () => {
    const second = getComputedStyle(
      document.getElementById("second") as Element,
    )

    expect(second.backgroundColor).not.toBe("rgba(0, 0, 0, 0)")
  })

  it("uses the same digit width, so columns of numbers can be read downwards", () => {
    const style = getComputedStyle(document.getElementById("table") as Element)

    expect(style.fontVariantNumeric).toContain("tabular-nums")
  })

  it("aligns the cells marked for it to the end", () => {
    const cell = document.querySelector("td[data-align='end']") as HTMLElement

    expect(getComputedStyle(cell).textAlign).toBe("end")
  })

  it("sets the attributes from the builder function", () => {
    expect(table()).toEqual({ class: "lt-table" })
    expect(table({ variant: "striped", hoverable: true })).toEqual({
      class: "lt-table",
      "data-variant": "striped",
      "data-hoverable": "",
    })
    expect("scroll" in table).toBe(false)
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("sortable columns", () => {
  /** The same table twice: with plain headers and with buttons. */
  beforeEach(() => {
    const row = (buttons: boolean, id: string) => `
      <table class="lt-table">
        <thead>
          <tr id="${id}">
            <th scope="col" ${buttons ? 'aria-sort="ascending"' : ""}>${buttons ? '<button type="button" class="lt-table__sort">Date</button>' : "Date"}</th>
            <th scope="col">${buttons ? '<button type="button" class="lt-table__sort">Amount</button>' : "Amount"}</th>
            <th scope="col" data-align="end" ${buttons ? 'aria-sort="descending"' : ""}>${buttons ? '<button type="button" class="lt-table__sort">Quantity</button>' : "Quantity"}</th>
          </tr>
        </thead>
        <tbody>
          <tr><td id="${id}-cell">4 March</td><td>EB 1,800</td><td data-align="end">3</td></tr>
        </tbody>
      </table>
    `
    mount(row(false, "without") + row(true, "with"))
  })

  /** Where the text in an element actually is, not where the box is. */
  function textBox(element: Element): DOMRect {
    const range = document.createRange()
    range.selectNodeContents(element)
    return range.getBoundingClientRect()
  }

  it("gives the header row the same height as without buttons", () => {
    const without = document.getElementById("without") as HTMLElement
    const withButtons = document.getElementById("with") as HTMLElement

    expect(withButtons.getBoundingClientRect().height).toBe(
      without.getBoundingClientRect().height,
    )
  })

  it("places the header text where it is without a button", () => {
    const button = document.querySelector(
      "#with .lt-table__sort",
    ) as HTMLElement
    const plain = document.querySelector("#without th") as HTMLElement
    const cell = document.getElementById("with-cell") as HTMLElement
    const fromRow = (text: Element, row: string) =>
      textBox(text).top -
      (document.getElementById(row) as HTMLElement).getBoundingClientRect().top

    expect(fromRow(button, "with")).toBe(fromRow(plain, "without"))
    expect(textBox(button).left).toBe(textBox(cell).left)
  })

  it("lets the text in an end-aligned header end where the numbers end", () => {
    const button = document.querySelector(
      "#with th[data-align='end'] .lt-table__sort",
    ) as HTMLElement
    const number = document.querySelector(
      "#with-cell ~ td[data-align='end']",
    ) as HTMLElement

    expect(textBox(button).right).toBeCloseTo(textBox(number).right, 1)
  })

  it("lets the button fill the cell, so the whole cell can be pressed", () => {
    const cell = document.querySelector("#with th") as HTMLElement
    const button = cell.querySelector(".lt-table__sort") as HTMLElement

    expect(button.getBoundingClientRect().width).toBe(
      cell.getBoundingClientRect().width,
    )
  })

  it("draws its own arrow for each direction, and one for none", () => {
    const arrow = (th: Element) =>
      getComputedStyle(
        th.querySelector(".lt-table__sort") as Element,
        "::after",
      ).maskImage
    const cells = [...document.querySelectorAll("#with th")]
    const direction = (th: Element) => th.getAttribute("aria-sort") ?? "unset"

    expect(cells.map(direction)).toEqual(["ascending", "unset", "descending"])
    const arrows = cells.map(arrow)
    for (const a of arrows) expect(a).toContain("svg")
    expect(new Set(arrows).size).toBe(3)
  })

  it("keeps the arrow out of the button's name", () => {
    const button = document.querySelector(
      "#with .lt-table__sort",
    ) as HTMLElement

    expect(getComputedStyle(button, "::after").content).toBe('""')
  })

  it("sets aria-sort on the header and the class on the button", () => {
    expect(tableSort()).toEqual({
      header: {},
      button: { class: "lt-table__sort", type: "button" },
    })
    for (const direction of tableSortDirections) {
      expect(tableSort({ direction }).header).toEqual({
        "aria-sort": direction,
      })
    }
    expect(tableSort.isDirection("ascending")).toBe(true)
    expect(tableSort.isDirection("none")).toBe(false)
  })

  it("gives a sorting link the class alone", () => {
    // The page: a link that sorts on the next page load gets the class
    // alone, since type="button" means nothing on <a>.
    expect(tableSort({ link: true }).button).toEqual({
      class: "lt-table__sort",
    })
    expect(tableSort({ link: true, direction: "ascending" }).header).toEqual({
      "aria-sort": "ascending",
    })
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("hidden text in a table that scrolls", () => {
  it("scrolls with the table and not with the page", () => {
    // The header of a column of buttons is usually `.lt-sr-only`, which is
    // `position: absolute`. The container was not positioned, so the text was
    // placed against the page, and the page could be dragged sideways.
    mount(`
      <div style="inline-size: 200px">
        <div class="lt-table-scroll" tabindex="0" role="region" aria-label="Offers">
          <table class="lt-table" style="inline-size: 3000px">
            <thead><tr><th scope="col">Item</th><th scope="col"><span class="lt-sr-only">Actions</span></th></tr></thead>
            <tbody><tr><td>Smartgun link</td><td><button type="button">Sell<span class="lt-sr-only"> the smartgun link</span></button></td></tr></tbody>
          </table>
        </div>
      </div>
    `)

    const page = document.documentElement
    expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth)
    // The table is still there to scroll to.
    const container = document.querySelector(".lt-table-scroll") as HTMLElement
    expect(container.scrollWidth).toBeGreaterThanOrEqual(3000)
  })
})

const get = (selector: string) => {
  const found = document.querySelector<HTMLElement>(selector)
  if (!found) throw new Error(`Missing ${selector}`)
  return found
}
const styleOf = (selector: string) => getComputedStyle(get(selector))
const box = (selector: string) => get(selector).getBoundingClientRect()

describe("a table in a cell", () => {
  /** An inner table, alone or in a cell. `id` goes on every element in it. */
  const inner = (id: string, attributes: string) => `
    <table ${attributes} id="${id}">
      <caption>Items</caption>
      <thead><tr><th scope="col">Item</th><th scope="col" data-align="end">Offer</th></tr></thead>
      <tbody>
        <tr><th scope="row">Link</th><td data-align="end">EB 1,800</td></tr>
        <tr><th scope="row">Plating</th><td data-align="end">EB 950</td></tr>
      </tbody>
    </table>`
  const PROPERTIES = [
    "backgroundColor",
    "borderBlockEndColor",
    "borderBlockEndWidth",
    "borderBlockStartWidth",
    "fontWeight",
    "paddingBlockStart",
    "paddingInlineStart",
    "position",
    "textAlign",
    "verticalAlign",
    "whiteSpace",
  ] as const
  const look = (id: string) =>
    [...get(`#${id}`).querySelectorAll("caption, tr, th, td")].map(
      (element) => {
        const style = getComputedStyle(element)
        return [
          element.tagName,
          ...PROPERTIES.map((property) => `${property}: ${style[property]}`),
        ].join(", ")
      },
    )

  for (const [name, attributes] of Object.entries({
    "an lt-table": 'class="lt-table"',
    "a plain table": "",
  }))
    it(`leaves ${name} as it is alone`, () => {
      mount(`
        ${inner("alone", attributes)}
        <table class="lt-table" data-variant="striped" data-hoverable data-density="compact" data-sticky>
          <thead><tr><th scope="col">Order</th></tr></thead>
          <tbody>
            <tr><td>LR-2079-0112</td></tr>
            <tr><td>${inner("inside", attributes)}</td></tr>
          </tbody>
        </table>
      `)

      expect(look("inside")).toEqual(look("alone"))
    })
})

describe("groups of rows and sums", () => {
  beforeEach(() => {
    mount(`
      <table class="lt-table">
        <thead>
          <tr><th scope="col" rowspan="2" id="spans">Item</th><th scope="colgroup" colspan="2" id="over">Value</th></tr>
          <tr><th scope="col" id="under">Appraised</th><th scope="col">Street</th></tr>
        </thead>
        <tbody>
          <tr><th scope="rowgroup" colspan="3" id="group">Left eye</th></tr>
          <tr><th scope="row" id="row">Link</th><td>1,800</td><td id="last-of-first">2,000</td></tr>
        </tbody>
        <tbody>
          <tr><th scope="rowgroup" id="record">LR-2079-0112</th><td>950</td><td id="last-of-last">1,000</td></tr>
        </tbody>
        <tfoot><tr><th scope="row" id="sum">Sum</th><td>2,750</td><td>3,000</td></tr></tfoot>
      </table>
    `)
  })

  const line = (id: string) => styleOf(`#${id}`).borderBlockEndWidth

  it("draws the strong line under the headings once", () => {
    expect(line("under")).toBe("2px")
    expect(line("spans")).toBe("2px")
    expect(line("over")).toBe("1px")
  })

  it("keeps the groups and the sums apart", () => {
    expect(line("last-of-first")).toBe("1px")
    expect(line("last-of-last")).toBe("0px")
    expect(line("sum")).toBe("0px")
    expect(styleOf("#sum").borderBlockStartWidth).toBe("2px")
  })

  it("has one weight for every heading", () => {
    const weights = ["under", "row", "group", "record", "sum"].map(
      (id) => styleOf(`#${id}`).fontWeight,
    )
    expect(new Set(weights)).toEqual(new Set(["600"]))
  })

  it("gives a surface to the heading over a group, and not to a record's", () => {
    expect(styleOf("#group").backgroundColor).not.toBe("rgba(0, 0, 0, 0)")
    expect(styleOf("#record").backgroundColor).toBe("rgba(0, 0, 0, 0)")
  })
})

describe("an amount in a narrow table", () => {
  const amount = (id: string) => `
    <table class="lt-table" style="inline-size: 60px">
      <thead><tr><th scope="col" data-align="end" id="${id}-heading">Offer in EB</th></tr></thead>
      <tbody><tr><td data-align="end" id="${id}">EB 1,800</td></tr></tbody>
    </table>`

  it("stays on one line where the table can be scrolled", () => {
    mount(`
      <div class="lt-table-scroll" tabindex="0" role="region" aria-label="Offers">${amount("scrolls")}</div>
      ${amount("alone")}
    `)
    const lines = (id: string) => {
      const range = document.createRange()
      range.selectNodeContents(get(`#${id}`))
      return new Set([...range.getClientRects()].map((r) => r.top)).size
    }

    expect(lines("scrolls")).toBe(1)
    expect(styleOf("#scrolls-heading").whiteSpace).toBe("normal")
    // Without a container there is nowhere else to take the room from.
    expect(lines("alone")).toBe(2)
  })
})

describe("the container around a wide table", () => {
  it("sets the attributes from the builder function", () => {
    expect(tableScroll({ label: "Recoveries" })).toEqual({
      class: "lt-table-scroll",
      role: "region",
      tabindex: "0",
      "aria-label": "Recoveries",
    })
    expect(
      tableScroll({ label: "Recoveries", axis: "both" })["data-axis"],
    ).toBe("both")
    expect(tableScroll.isAxis("both")).toBe(true)
    expect(tableScroll.isAxis("block")).toBe(false)
  })

  const rows = '<tr><td style="block-size: 40px">Row</td></tr>'.repeat(60)

  it("scrolls sideways only, also with a height of its own", () => {
    mount(`
      <div class="lt-table-scroll" tabindex="0" role="region" aria-label="Orders" style="block-size: 100px">
        <table class="lt-table"><tbody>${rows}</tbody></table>
      </div>
    `)
    const container = get(".lt-table-scroll")
    expect(getComputedStyle(container).overflowY).not.toBe("auto")
  })

  it("scrolls both ways in a height of its own with data-axis", () => {
    mount(`
      <div class="lt-table-scroll" data-axis="both" tabindex="0" role="region" aria-label="Orders" style="--lt-table-scroll-height: 200px">
        <table class="lt-table" style="inline-size: 3000px"><tbody>${rows}</tbody></table>
      </div>
    `)
    const container = get(".lt-table-scroll")
    container.scrollTo(100, 100)
    expect(container.clientHeight).toBeLessThanOrEqual(200)
    // Firefox scrolls in whole pixels of the screen, and gives 99.55.
    expect([container.scrollLeft, container.scrollTop].map(Math.round)).toEqual(
      [100, 100],
    )
  })

  it("is as wide as its table in a cell", () => {
    // Told to ask for no width, it was 16 pixels beside a cell with text.
    mount(`
      <div style="inline-size: 700px">
        <table class="lt-table"><tbody><tr>
          <th scope="row">LR-2079-0112</th>
          <td>Two items removed intact, and the next of kin was not found</td>
          <td><div class="lt-table-scroll" tabindex="0" role="region" aria-label="Items">
            <table class="lt-table"><tbody><tr><th scope="row">Link</th><td>1,800</td></tr></tbody></table>
          </div></td>
        </tr></tbody></table>
      </div>
    `)
    expect(get(".lt-table-scroll").clientWidth).toBeGreaterThan(100)
  })
})

describe("a denser table", () => {
  it("has less room in its cells, and not in a table in one of them", () => {
    const cell = (id: string) => `<td id="${id}">LR-2079-0112</td>`
    mount(`
      <table class="lt-table"><tbody><tr>${cell("plain")}</tr></tbody></table>
      <table class="lt-table" data-density="compact">
        <thead><tr><th scope="col"><button class="lt-table__sort" type="button" id="sort">Order</button></th></tr></thead>
        <tbody>
          <tr>${cell("dense")}</tr>
          <tr><td><table class="lt-table"><tbody><tr>${cell("inner")}</tr></tbody></table></td></tr>
        </tbody>
      </table>
    `)

    expect(box("#dense").height).toBeLessThan(box("#plain").height)
    expect(styleOf("#sort").paddingBlockStart).toBe(
      styleOf("#dense").paddingBlockStart,
    )
    expect(styleOf("#inner").paddingBlockStart).toBe(
      styleOf("#plain").paddingBlockStart,
    )
  })

  it("comes from the builder function", () => {
    expect(table({ density: "compact", sticky: true })).toEqual({
      class: "lt-table",
      "data-density": "compact",
      "data-sticky": "",
    })
    expect(table({ density: "default", sticky: false })).toEqual({
      class: "lt-table",
    })
    expect(table.isDensity("compact")).toBe(true)
    expect(table.isDensity("dense")).toBe(false)
  })
})

describe("headings that stay in view", () => {
  function register({ direction = "ltr", select = false } = {}) {
    const choose = (id: string) =>
      select
        ? `<td><label class="lt-table__select"><input class="lt-checkbox" type="checkbox" id="${id}"><span class="lt-sr-only">Choose</span></label></td>`
        : ""
    mount(`
      <div dir="${direction}">
        <div class="lt-table-scroll" data-axis="both" tabindex="0" role="region" aria-label="Orders"
             style="--lt-table-scroll-height: 300px; inline-size: 360px">
          <table class="lt-table" data-sticky data-variant="striped" style="inline-size: 1500px">
            <thead><tr id="headings">${choose("all")}<th scope="col" id="corner">Order</th>${"<th scope='col'>Column</th>".repeat(6)}</tr></thead>
            <tbody>
              ${Array.from({ length: 40 }, (_, i) => `<tr>${choose(`c${i}`)}<th scope="row" id="r${i}">LR-${i}</th>${`<td><a href="#x" id="a${i}">Value</a></td>`}${"<td>Value</td>".repeat(5)}</tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `)
    return get(".lt-table-scroll")
  }

  for (const direction of ["ltr", "rtl"])
    for (const select of [false, true])
      it(`keeps both in their places (${direction}${select ? ", rows can be chosen" : ""})`, () => {
        const container = register({ direction, select })
        const start = (id: string) => {
          const rect = box(`#${id}`)
          return Math.round(direction === "ltr" ? rect.left : rect.right)
        }
        const before = { corner: start("corner"), row: start("r20") }

        container.scrollTo(direction === "ltr" ? 500 : -500, 600)

        expect(Math.round(box("#corner").top)).toBe(
          Math.round(container.getBoundingClientRect().top),
        )
        expect(start("corner")).toBe(before.corner)
        expect(start("r20")).toBe(before.row)
        // The cells beside the headings have gone under them.
        const cell = box("#a20")
        const edge = box("#r20")
        if (direction === "ltr") expect(cell.left).toBeLessThan(edge.right)
        else expect(cell.right).toBeGreaterThan(edge.left)
      })

  it("keeps the heading over the rows' names without a box for all of them", () => {
    const container = register({ select: true })
    get("#headings > td").innerHTML =
      '<span class="lt-table__select"><span class="lt-sr-only">Choose</span></span>'
    container.scrollTo(500, 0)
    expect(Math.round(box("#corner").left)).toBe(Math.round(box("#r2").left))
  })

  it("gives the cells over moving content a surface, the row's own", () => {
    register()
    const surface = (id: string) => styleOf(`#${id}`).backgroundColor

    expect(surface("corner")).not.toBe("rgba(0, 0, 0, 0)")
    expect(surface("r0")).not.toBe("rgba(0, 0, 0, 0)")
    // Striped: every other row has another one.
    expect(surface("r1")).not.toBe(surface("r0"))
    expect(surface("r2")).toBe(surface("r0"))
  })

  it("brings a link out from behind the headings", () => {
    // What a browser does when a link gets focus, which WebKit does in its own
    // time: the nearest place in view, with `scroll-margin` counted.
    const container = register()
    for (const i of [8, 20, 31]) {
      const link = get(`#a${i}`)
      container.scrollTo(0, 0)
      const place = link.getBoundingClientRect()
      const origin = container.getBoundingClientRect()
      // Behind both: at the very corner of what is in view.
      container.scrollTo(place.left - origin.left, place.top - origin.top)
      expect(box(`#a${i}`).top, `a${i} starts behind`).toBeLessThan(
        box("#headings").bottom,
      )

      link.scrollIntoView({ block: "nearest", inline: "nearest" })

      expect(box(`#a${i}`).top, `a${i}`).toBeGreaterThanOrEqual(
        box("#headings").bottom,
      )
      expect(box(`#a${i}`).left, `a${i}`).toBeGreaterThanOrEqual(
        box(`#r${i}`).right,
      )
    }
  })

  it("brings what a link to the page leads to out from behind the headings", () => {
    // A link to `#…` scrolls its target to the top of what is in view, as
    // scrollIntoView with block "start" does: a row, a row's heading or a
    // record, none of which gets focus.
    const container = register()
    get("#r20").closest("tr")?.setAttribute("id", "row20")
    // The rows from the tenth on are a record of their own.
    const record = document.createElement("tbody")
    record.id = "record"
    record.append(
      ...[...(get("tbody") as HTMLTableSectionElement).rows].slice(10),
    )
    get("table").append(record)
    for (const id of ["row20", "r31", "record"]) {
      container.scrollTo(0, 0)
      get(`#${id}`).scrollIntoView({ block: "start" })
      expect(Math.round(box(`#${id}`).top), id).toBeGreaterThanOrEqual(
        Math.round(box("#headings").bottom),
      )
    }
  })

  it("brings an element deep in a cell that the address points at out from behind the headings", async () => {
    // A link to `#…` can lead further in than a row or a cell: a paragraph
    // or a heading in a record. Only what the address points at gets the
    // margin, so a list a component in a cell scrolls by itself does not.
    const container = register()
    const cell = get("#a20").closest("td") as HTMLElement
    cell.innerHTML = `<div><p id="due-note">Due 4 March 2079</p></div>`
    const { pathname, search } = location
    try {
      container.scrollTo(0, 0)
      location.hash = "#due-note"
      await waitForPaint()
      expect(get("#due-note").matches(":target")).toBe(true)
      expect(Math.round(box("#due-note").top)).toBeGreaterThanOrEqual(
        Math.round(box("#headings").bottom),
      )
    } finally {
      history.replaceState(null, "", pathname + search)
    }
  })

  /*
   * The margin that keeps a link clear of the headings is for what the
   * table's own rows hold. A component in a cell that scrolls a list of its
   * own, as a suggestion does on every arrow key, must scroll as it does in
   * any table. A margin on each option made the list jump on every key.
   */
  it("leaves the scrolling in a suggestion's list to the suggestion", async () => {
    defineLtSuggestion()
    const keys = Array.from({ length: 12 }, (_, i) => `b${i}`)
    const walk = async (sticky: boolean) => {
      const field = suggestion({ id: "breaker", keys })
      mount(`
        <table class="lt-table" ${sticky ? "data-sticky" : ""}>
          <thead><tr><th scope="col">Breaker</th></tr></thead>
          <tbody><tr><td>
            <lt-suggestion>
              <label ${attr(field.label)}>Breaker</label>
              <input ${attr(field.control)} name="breaker">
              <ul ${attr(field.list)}>${field.options.map((o, i) => `<li ${attr(o)}>Breaker ${i}</li>`).join("")}</ul>
              <p ${attr(field.empty)}>No matches</p><span ${attr(field.status)}></span>
            </lt-suggestion>
          </td></tr></tbody>
        </table>`)
      await waitForPaint()
      const input = get("input")
      const list = get("[role='listbox']")
      input.focus()
      for (let i = 0; i < 12; i++) await userEvent.keyboard("{ArrowDown}")
      const seen: number[] = []
      for (let i = 0; i < 6; i++) {
        await userEvent.keyboard("{ArrowUp}")
        await waitForPaint()
        const active = get(`#${input.getAttribute("aria-activedescendant")}`)
        seen.push(
          Math.round(
            active.getBoundingClientRect().top -
              list.getBoundingClientRect().top,
          ),
        )
      }
      return seen
    }
    const plain = await walk(false)
    expect(await walk(true)).toEqual(plain)
  })

  it("lets go in a window too small for both headings and rows", async () => {
    const { innerWidth, innerHeight } = window
    register()
    expect(styleOf("#r0").position).toBe("sticky")
    await page.viewport(300, 300)
    try {
      expect(styleOf("#r0").position).toBe("static")
      expect(styleOf("thead").position).toBe("static")
    } finally {
      await page.viewport(innerWidth, innerHeight)
    }
  })
})

describe("choosing rows", () => {
  beforeEach(() => {
    mount(`
      <form>
        <table class="lt-table">
          <thead><tr>
            <td><label class="lt-table__select"><input class="lt-checkbox" type="checkbox" id="all"><span class="lt-sr-only">Choose all</span></label></td>
            <th scope="col">Order</th><th scope="col">Paid</th>
          </tr></thead>
          <tbody>
            <tr id="first"><td id="cell"><label class="lt-table__select"><input class="lt-checkbox" type="checkbox" name="order" value="0112" id="box"><span class="lt-sr-only">Choose LR-2079-0112</span></label></td>
              <th scope="row">LR-2079-0112<br>and a second line</th><td><input class="lt-checkbox" type="checkbox" aria-label="Paid" id="paid"></td></tr>
            <tr id="second"><td><table class="lt-table"><tbody><tr><td><label class="lt-table__select"><input class="lt-checkbox" type="checkbox" id="inner"><span class="lt-sr-only">Choose the link</span></label></td></tr></tbody></table></td><th scope="row">LR-2079-0113</th><td></td></tr>
          </tbody>
        </table>
      </form>
    `)
  })

  const surface = (id: string) => styleOf(`#${id}`).backgroundColor

  it("can be pressed anywhere in the cell", async () => {
    const cell = box("#cell")
    await userEvent.click(get("#cell"), {
      position: { x: 2, y: Math.floor(cell.height) - 3 },
      force: true,
    })

    expect((get("#box") as HTMLInputElement).checked).toBe(true)
    expect(
      new FormData(get("form") as HTMLFormElement).getAll("order"),
    ).toEqual(["0112"])
  })

  it("shows the chosen row by its own box alone", async () => {
    const plain = surface("first")
    ;(get("#paid") as HTMLInputElement).click()
    ;(get("#inner") as HTMLInputElement).click()
    expect(surface("first")).toBe(plain)
    expect(surface("second")).toBe(plain)

    ;(get("#box") as HTMLInputElement).click()
    expect(surface("first")).not.toBe(plain)
  })

  // A line in the accent colour down the start of a row is what generated
  // pages are known by. The surface and the ticked box say it; the line is
  // left for high contrast, where the surface is gone.
  it("draws no line at the start of a chosen row", () => {
    ;(get("#box") as HTMLInputElement).click()
    expect(
      getComputedStyle(get("#first .lt-table__select"), "::after")
        .borderInlineStartWidth,
    ).toBe("0px")
  })

  it("lets the box itself take the press, for Firefox with Shift", () => {
    const { left, top, width, height } = box("#box")
    expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(
      get("#box"),
    )
  })

  it("has the class from the builder function", () => {
    expect(table.select).toBe("lt-table__select")
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe.skipIf(server.browser !== "chromium")("a table on paper", () => {
  afterEach(async () => {
    await cdp().send("Emulation.setEmulatedMedia", { media: "" })
  })

  it("prints all of it, with the headings of sorted columns on every sheet", async () => {
    mount(`
      <div class="lt-table-scroll" data-axis="both" tabindex="0" role="region" aria-label="Orders">
        <table class="lt-table" data-sticky>
          <thead><tr><th scope="col"><button class="lt-table__sort" type="button">Order</button></th></tr></thead>
          <tbody><tr><th scope="row">LR-2079-0112</th></tr></tbody>
        </table>
      </div>
    `)
    const height = box("thead").height
    await cdp().send("Emulation.setEmulatedMedia", { media: "print" })
    await waitForPaint()

    expect(styleOf(".lt-table-scroll").overflowY).toBe("visible")
    expect(styleOf(".lt-table-scroll").maxBlockSize).toBe("none")
    expect(styleOf("thead").position).toBe("static")
    // Chromium leaves a <button> out of the headings it repeats.
    expect(styleOf(".lt-table__sort").display).toBe("contents")
    expect(box("thead").height).toBeCloseTo(height, 0)
  })
})

describe("what opens from an amount", () => {
  it.each([
    [
      "a dialog",
      `<dialog class="lt-dialog" id="opened"><div class="lt-dialog__body">TEXT</div></dialog>`,
    ],
    [
      "a popover",
      `<div class="lt-popover" popover="manual" id="opened">TEXT</div>`,
    ],
    [
      "a tooltip",
      `<span class="lt-tooltip"><button type="button">?</button><span class="lt-tooltip__bubble" role="tooltip" id="opened" style="display: block">TEXT</span></span>`,
    ],
  ])("%s wraps its text, though the amount does not", (_name, markup) => {
    const text =
      "The offer stands for thirty days, and is lower when the item has been removed by somebody else."
    mount(`
      <div class="lt-table-scroll"><table class="lt-table"><tbody><tr>
        <td data-align="end">EB 1,800 ${markup.replace("TEXT", text)}</td>
      </tr></tbody></table></div>
    `)
    const opened = document.getElementById("opened") as HTMLElement
    if (opened.popover) opened.showPopover()
    if (opened instanceof HTMLDialogElement) opened.showModal()

    for (const box of [opened, ...opened.children])
      expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth)
    expect(getComputedStyle(opened).textAlign).toBe("start")
  })
})

// The surface of the first row and the arrow say that a record is open, and
// the content keeps the page's surface. A line down the start of all of it
// is left for high contrast.
describe("an open record", () => {
  it("draws no line down its start", () => {
    mount(`
      <table class="lt-table"><tbody>
        <tr><th scope="rowgroup" id="first"><details class="lt-table__opener" open><summary>LR-2079-0112</summary></details></th><td>4 March</td></tr>
        <tr><td colspan="2"><div class="lt-table__content" id="content">Text</div></td></tr>
      </tbody></table>
    `)

    expect(styleOf("#first").boxShadow).toBe("none")
    expect(styleOf("#content").borderInlineStartWidth).toBe("0px")
  })
})
