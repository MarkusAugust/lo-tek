/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { list } from "./list"

import "../../../tokens/tokens.css"
import "./list.css"

describe("lt-list", () => {
  beforeEach(() => {
    mount(`
      <ul class="lt-list" id="regular">
        <li>Floor plans</li>
        <li>Guard rotation for sub-level two</li>
      </ul>
      <ul class="lt-list" data-variant="plain" id="plain">
        <li>Ordered 4 March</li>
        <li>Waiting for a crew</li>
      </ul>
      <ul class="lt-list" data-variant="divided" id="divided">
        <li>Job 222-0481</li>
        <li>Job 222-0482</li>
      </ul>
    `)
  })

  it("removes the bullets without removing the list", () => {
    const plain = document.getElementById("plain") as HTMLElement

    expect(getComputedStyle(plain).listStyleType).toBe("none")
    // The element is still a <ul>, so the screen reader says how many
    // items the list has. That is exactly why the variant exists.
    expect(plain.tagName).toBe("UL")
    expect(plain.querySelectorAll("li")).toHaveLength(2)
  })

  it("draws a line between the rows in the divided variant", () => {
    const second = document.querySelectorAll("#divided li")[1] as HTMLElement

    expect(getComputedStyle(second).borderBlockStartWidth).toBe("1px")
  })

  it("sets the attributes from the builder function", () => {
    expect(list()).toEqual({ class: "lt-list" })
    for (const variant of ["plain", "divided"] as const)
      expect(list({ variant })).toEqual({
        class: "lt-list",
        "data-variant": variant,
        role: "list",
      })
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

const rect = (id: string) =>
  (document.getElementById(id) as HTMLElement).getBoundingClientRect()
const items = (id: string) =>
  [...document.querySelectorAll(`#${id} > li`)].map((li) =>
    li.getBoundingClientRect(),
  )

describe("the space between the items", () => {
  for (const [name, variant, style, gap] of [
    ["4 pixels", "", "", 4],
    ["what --lt-list-gap says", "", "--lt-list-gap: 12px", 12],
    ["4 pixels in a plain list", 'data-variant="plain"', "", 4],
    [
      "what --lt-list-gap says in a plain list",
      'data-variant="plain"',
      "--lt-list-gap: 12px",
      12,
    ],
  ] as const) {
    it(`is ${name}, and not above the first or below the last`, () => {
      mount(`<ul class="lt-list" ${variant} id="list" style="${style}">
        <li>Floor plans</li><li>Guard rotation</li><li>Camera map</li></ul>`)
      const [first, second, third] = items("list")

      expect(first.top).toBeCloseTo(rect("list").top, 1)
      expect(second.top - first.bottom).toBeCloseTo(gap, 1)
      expect(third.top - second.bottom).toBeCloseTo(gap, 1)
      expect(third.bottom).toBeCloseTo(rect("list").bottom, 1)
    })
  }

  it("is the same in a list that is higher than its items", () => {
    mount(`<div style="display: flex; block-size: 400px"><ul class="lt-list" data-variant="plain" id="list">
      <li>Floor plans</li><li>Guard rotation</li></ul></div>`)
    const [first, second] = items("list")

    expect(rect("list").height).toBeCloseTo(400, 1)
    expect(second.top - first.bottom).toBeCloseTo(4, 1)
    expect(second.bottom - first.top).toBeLessThan(100)
  })
})

/*
 * A plain list is where cards stand in a grid and places in a row. Each
 * layout is held to the same list without LO-TEK, so nothing of the list's
 * own layout is left in the page's.
 */
describe("a plain list the page lays out itself", () => {
  const places = (list: string) => {
    mount(
      `<div style="inline-size: 600px; font: 16px/1.5 sans-serif">${list}</div>`,
    )
    return items("list").map((item) =>
      [item.left, item.top, item.width, item.height].map(Math.round),
    )
  }
  const ITEMS = "<li>Incidents</li><li>Sectors and more</li><li>Relays</li>"

  for (const [name, layout] of [
    ["a grid", "display: grid; grid-template-columns: repeat(3, 1fr)"],
    ["a row", "display: flex"],
    ["a centred row", "display: flex; align-items: center"],
    ["a grid that flows in columns", "display: grid; grid-auto-flow: column"],
    [
      "a grid with columns of one width",
      "display: grid; grid-auto-flow: column; grid-auto-columns: 1fr",
    ],
    [
      "a grid with its rows given",
      "display: grid; grid-auto-flow: column; grid-template-rows: auto auto",
    ],
    ["an inline grid", "display: inline-grid; grid-auto-flow: column"],
  ])
    it(`has its items where a list without LO-TEK has them, in ${name}`, () => {
      const style = `${layout}; gap: 16px`
      const own = places(
        `<ul id="list" style="${style}; margin: 0; padding: 0; list-style: none; line-height: var(--lt-line-height-article)">${ITEMS}</ul>`,
      )
      expect(new Set(own.map(([left]) => left)).size).toBeGreaterThan(1)
      expect(
        places(
          `<ul class="lt-list" data-variant="plain" id="list" style="${style}">${ITEMS}</ul>`,
        ),
      ).toEqual(own)
    })
})

/** With bullets or lines the list is a block, and takes what a block takes. */
describe("a list with bullets or lines", () => {
  for (const variant of ["", 'data-variant="divided"']) {
    it(`can be in columns ${variant}`, () => {
      mount(`<ul class="lt-list" ${variant} id="list" style="columns: 2; inline-size: 400px">
        <li>Crowbar</li><li>Sidewinder</li><li>Lullaby</li><li>Nightcap</li></ul>`)
      const [first, , , last] = items("list")

      expect(last.left).toBeGreaterThan(first.right - 1)
      expect(last.top).toBeLessThan(last.height * 3)
    })

    it(`can have its items on a line ${variant}`, () => {
      mount(`<style>#list > li { display: inline-block }</style>
        <ul class="lt-list" ${variant} id="list"><li>Crowbar</li><li>Sidewinder</li></ul>`)
      const [first, second] = items("list")

      expect(second.left).toBeGreaterThan(first.left)
      expect(second.top).toBeLessThan(first.bottom)
    })
  }
})

/*
 * Astro puts an <astro-island> without a box of its own around an <li> that
 * has a script in the browser, and writes a <style> and a <script> before
 * the first.
 */
describe("items with an element without a box around them", () => {
  const island = (text: string) =>
    `<astro-island style="display: contents"><li>${text}</li></astro-island>`
  const lines = () =>
    [...document.querySelectorAll("#list li")].map((item) => {
      const style = getComputedStyle(item)
      return [style.paddingBlockStart, style.borderBlockStartWidth]
    })

  for (const [name, html] of Object.entries({
    "each item": `<style></style><script></script>${island("A")}${island("B")}${island("C")}`,
    "all of them": `<my-rows style="display: contents"><li>A</li><li>B</li><li>C</li></my-rows>`,
    "the first": `${island("A")}<li>B</li><li>C</li>`,
    "the second": `<li>A</li>${island("B")}<li>C</li>`,
  })) {
    it(`have the padding and the lines of a divided list, around ${name}`, () => {
      mount(`<ul class="lt-list" data-variant="divided" id="list">${html}</ul>`)
      expect(lines()).toEqual([
        ["8px", "0px"],
        ["8px", "1px"],
        ["8px", "1px"],
      ])
    })

    it.each([
      ["a plain list", 'data-variant="plain"'],
      ["a list with bullets", ""],
    ])(`have the space of %s, around ${name}`, (_name, variant) => {
      mount(`<ul class="lt-list" ${variant} id="list">${html}</ul>`)
      const [first, second, third] = [
        ...document.querySelectorAll("#list li"),
      ].map((item) => item.getBoundingClientRect())
      expect(second.top - first.bottom).toBeCloseTo(4, 1)
      expect(third.top - second.bottom).toBeCloseTo(4, 1)
    })
  }
})

describe("a list inside an item", () => {
  const inner = (attributes: string) =>
    `<ul ${attributes} id="inner"><li>Crowbar</li><li>Sidewinder</li></ul>`

  for (const variant of ["", 'data-variant="plain"', 'data-variant="divided"'])
    it(`is the page's own when it has no class, in a list ${variant}`, () => {
      // In a list of the page's own, since the marker of a list in a list is
      // another, and on Linux that gives another height.
      mount(
        `<ul style="font: inherit"><li>Breakers ${inner('style="margin: 0"')}</li></ul>`,
      )
      const alone = rect("inner").height
      mount(`<ul class="lt-list" ${variant} style="line-height: normal; font: inherit">
        <li>Breakers ${inner('style="margin: 0"')}</li><li>Other</li></ul>`)

      expect(rect("inner").height).toBeCloseTo(alone, 1)
      expect(
        getComputedStyle(document.querySelectorAll("#inner li")[1])
          .borderBlockStartWidth,
      ).toBe("0px")
    })

  for (const [outer, own] of [
    ["divided", "plain"],
    ["plain", "divided"],
    ["divided", "default"],
  ])
    it(`has the look of its own variant: ${own} in ${outer}`, () => {
      const attributes = `class="lt-list" data-variant="${own}"`
      mount(inner(attributes))
      const alone = rect("inner").height
      mount(
        `<ul class="lt-list" data-variant="${outer}"><li>Breakers ${inner(attributes)}</li><li>Other</li></ul>`,
      )

      expect(rect("inner").height).toBeCloseTo(alone, 1)
    })

  it("stands as far under the text as the items from each other", () => {
    mount(`<ul class="lt-list"><li><span id="text" style="display: block">Breakers</span>
      ${inner('class="lt-list"')}</li></ul>`)
    expect(rect("inner").top - rect("text").bottom).toBeCloseTo(4, 1)
  })
})

describe("content wider than the list", () => {
  it("stays in its own item, and does not widen the others", () => {
    mount(`<div style="inline-size: 200px"><ul class="lt-list" data-variant="plain" id="list">
      <li><div style="overflow-x: auto"><div style="inline-size: 900px">Wide</div></div></li>
      <li><div style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis">
        Crowbar, cutter, for Coldmere ice and nothing else in the catalogue</div></li>
      <li>Lullaby</li>
    </ul></div>`)
    expect(items("list").map((item) => item.width)).toEqual([200, 200, 200])
  })

  it("gives the list the width of its longest word, where it has to be narrow", () => {
    mount(`<div style="display: flex; inline-size: 120px">
      <ul class="lt-list" data-variant="plain" id="list"><li><span id="word">Sidewinder</span></li></ul>
      <div style="flex: none; inline-size: 120px">Beside</div></div>`)
    expect(rect("list").width).toBeGreaterThanOrEqual(
      Math.floor(rect("word").width),
    )
  })
})

it("a plain list that is a popover is hidden until it is opened", () => {
  mount(
    `<ul class="lt-list" data-variant="plain" popover id="list"><li>A</li></ul>`,
  )
  const list = document.getElementById("list") as HTMLElement
  expect(list.checkVisibility()).toBe(false)

  list.showPopover()
  expect(list.checkVisibility()).toBe(true)
  expect(getComputedStyle(list).display).toBe("grid")
})
