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
  for (const [name, style, gap] of [
    ["4 pixels", "", 4],
    ["what --lt-list-gap says", "--lt-list-gap: 12px", 12],
  ] as const) {
    it(`is ${name}, and not above the first or below the last`, () => {
      mount(`<ul class="lt-list" id="list" style="${style}">
        <li>Floor plans</li><li>Guard rotation</li><li>Camera map</li></ul>`)
      const [first, second, third] = items("list")

      expect(first.top).toBeCloseTo(rect("list").top, 1)
      expect(second.top - first.bottom).toBeCloseTo(gap, 1)
      expect(third.top - second.bottom).toBeCloseTo(gap, 1)
      expect(third.bottom).toBeCloseTo(rect("list").bottom, 1)
    })
  }

  it("is the same in a list that is higher than its items", () => {
    mount(`<div style="display: flex; block-size: 400px"><ul class="lt-list" id="list">
      <li>Floor plans</li><li>Guard rotation</li></ul></div>`)
    const [first, second] = items("list")

    expect(rect("list").height).toBeCloseTo(400, 1)
    expect(second.top - first.bottom).toBeCloseTo(4, 1)
    expect(second.bottom - first.top).toBeLessThan(100)
  })
})

describe("a list the page lays out itself", () => {
  for (const variant of ["", 'data-variant="plain"']) {
    for (const [name, layout] of [
      ["a grid", "display: grid; grid-template-columns: repeat(3, 1fr)"],
      ["a row", "display: flex"],
      ["a centred row", "display: flex; align-items: center"],
    ]) {
      it(`has its items on one line, in ${name} ${variant}`, () => {
        mount(`<ul class="lt-list" ${variant} id="list" style="${layout}">
          <li>Crowbar</li><li>Sidewinder</li><li>Lullaby</li></ul>`)
        const [first, second, third] = items("list")

        expect(second.left).toBeGreaterThan(first.left)
        expect([second.top, third.top]).toEqual([first.top, first.top])
        expect([second.bottom, third.bottom]).toEqual([
          first.bottom,
          first.bottom,
        ])
      })
    }
  }
})

describe("a list inside an item", () => {
  const inner = (attributes: string) =>
    `<ul ${attributes} id="inner"><li>Crowbar</li><li>Sidewinder</li></ul>`

  for (const variant of ["", 'data-variant="plain"', 'data-variant="divided"'])
    it(`is the page's own when it has no class, in a list ${variant}`, () => {
      mount(`${inner('style="margin: 0"')}`)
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
