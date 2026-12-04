/// <reference path="../../../types/css.d.ts" />

import { afterEach, describe, expect, it } from "vitest"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { descriptionList } from "./description-list"

import "../../../tokens/tokens.css"
import "../badge/badge.css"
import "../button/button.css"
import "../link/link.css"
import "../paragraph/paragraph.css"
import "./description-list.css"

const box = (selector: string) => {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`Missing ${selector}`)
  return element.getBoundingClientRect()
}

/** Where the text of an element starts and ends, not its box. */
function text(selector: string) {
  const range = document.createRange()
  range.selectNodeContents(document.querySelector(selector) as Element)
  return range.getBoundingClientRect()
}

/** The order, at `inlineSize`. */
const order = (inlineSize: string, attributes = "") => `
  <div style="inline-size: ${inlineSize}">
    <dl class="lt-description-list" ${attributes}>
      <div id="objective">
        <dt>Objective</dt>
        <dd>Recover the courier's bag, clean, before the deadline, and leave the courier where he is</dd>
      </div>
      <div id="delivery">
        <dt>Where the crew hands it over</dt>
        <dd id="first">Saltline Tower</dd>
        <dd id="second">Dock 4, after dark</dd>
      </div>
      <div id="status">
        <dt>Status</dt>
        <dd><span class="lt-badge">Waiting for a crew</span></dd>
      </div>
      <div id="budget">
        <dt>Budget</dt>
        <dd>EB 5,000,000 <button class="lt-button" data-variant="ghost" data-size="small">Change</button></dd>
      </div>
    </dl>
  </div>`

const ROWS = ["objective", "delivery", "status", "budget"]

describe("lt-description-list", () => {
  afterEach(() => {
    document.documentElement.style.fontSize = ""
  })

  it("has the values in one straight column beside the labels", () => {
    mount(order("40rem"))

    const start = box("#objective dd").left
    for (const row of ROWS) {
      expect(box(`#${row} dd`).left, row).toBeCloseTo(start, 0)
      expect(box(`#${row} dt`).right, row).toBeLessThan(start)
    }
  })

  it("has every value of one label in the column, one right under the other, also beside a label of two lines", () => {
    mount(order("40rem"))

    expect(box("#delivery dt").height).toBeGreaterThan(box("#first").height)
    expect(box("#first").top).toBeCloseTo(box("#delivery dt").top, 0)
    expect(box("#second").left).toBeCloseTo(box("#first").left, 0)
    expect(box("#second").top).toBeCloseTo(box("#first").bottom, 0)
    // And the next pair is under the label, when that is the taller one.
    expect(box("#status").top).toBeGreaterThanOrEqual(
      box("#delivery dt").bottom,
    )
  })

  it("has two labels for one value under each other, with the value beside the first", () => {
    const two = (inlineSize: string) =>
      mount(`<div style="inline-size: ${inlineSize}"><dl class="lt-description-list">
        <div><dt id="one">Crew</dt><dt id="two">Contact</dt><dd id="value">Dead Pixel</dd></div>
        <div id="next"><dt>Budget</dt><dd>EB 5,000,000</dd></div>
      </dl></div>`)

    two("40rem")
    expect(box("#two").left).toBeCloseTo(box("#one").left, 0)
    expect(box("#two").top).toBeCloseTo(box("#one").bottom, 0)
    expect(text("#value").top).toBeCloseTo(text("#one").top, 0)
    expect(text("#value").left).toBeCloseTo(text("#next dd").left, 0)
    expect(box("#next").top).toBeGreaterThanOrEqual(box("#two").bottom)

    two("18rem")
    expect(text("#two").top).toBeGreaterThanOrEqual(text("#one").bottom - 1)
    expect(text("#value").top).toBeGreaterThanOrEqual(text("#two").bottom - 1)
    expect(text("#value").left).toBeCloseTo(text("#one").left, 0)
  })

  it("has the label on the line of the value, also when the value is taller than text", () => {
    mount(order("40rem"))

    for (const row of ["status", "budget"]) {
      const label = text(`#${row} dt`)
      const value = text(`#${row} dd`)
      // The label is within the height of the badge or the button.
      expect(label.top, row).toBeGreaterThanOrEqual(value.top - 1)
      expect(label.bottom, row).toBeLessThanOrEqual(value.bottom + 1)
    }
  })

  it("has the values under the labels where it has no room, however wide the window is", () => {
    mount(order("18rem"))

    for (const row of ROWS) {
      const label = text(`#${row} dt`)
      const value = text(`#${row} dd`)
      expect(value.top, row).toBeGreaterThanOrEqual(label.bottom - 1)
      expect(value.left, row).toBeCloseTo(label.left, 0)
    }
    expect(text("#second").left).toBeCloseTo(text("#first").left, 0)
    expect(text("#second").top).toBeGreaterThanOrEqual(
      text("#first").bottom - 1,
    )
  })

  it("has them under each other at 200 % text in a place that had room", () => {
    mount(order("400px"))
    expect(box("#objective dd").left).toBeGreaterThan(
      box("#objective dt").right,
    )

    document.documentElement.style.fontSize = "200%"
    expect(box("#objective dd").top).toBeGreaterThanOrEqual(
      box("#objective dt").bottom - 1,
    )
  })

  it("never makes the page wider, with a long unbroken value or label", () => {
    const long = "222-0481-AV-2079-".repeat(8)
    for (const inlineSize of ["18rem", "40rem"]) {
      mount(`<div id="place" style="inline-size: ${inlineSize}">
        <dl class="lt-description-list">
          <div><dt>Reference</dt><dd>${long}</dd></div>
          <div><dt>${long}</dt><dd>Reference</dd></div>
          <div><dt>Deposit</dt><dd data-align="end">${long}</dd></div>
        </dl></div>`)

      const place = document.getElementById("place") as HTMLElement
      expect(place.scrollWidth, inlineSize).toBe(place.clientWidth)
    }
  })

  it("gives way to something wide beside it, and keeps the words in the labels whole", () => {
    mount(`<div style="display: flex; inline-size: 20rem">
      <div style="flex: none; inline-size: 19rem"></div>
      <dl class="lt-description-list"><div><dt>Objective</dt><dd>222-0481-AV-2079</dd></div></dl>
    </div>`)

    expect(box(".lt-description-list dt").height).toBe(24)
  })

  it("mirrors in a language from right to left", () => {
    mount(`<div dir="rtl">${order("40rem")}</div>`)

    expect(box("#objective dd").right).toBeLessThan(box("#objective dt").left)
    expect(box("#second").right).toBeCloseTo(box("#first").right, 0)
  })

  it("draws a line between the pairs, and not around them, in the divided variant", () => {
    mount(order("40rem", 'data-variant="divided"'))

    const lines = ROWS.map(
      (row) =>
        getComputedStyle(document.getElementById(row) as Element)
          .borderBlockStartWidth,
    )
    expect(lines).toEqual(["0px", "1px", "1px", "1px"])
    expect(box("#budget").width).toBeCloseTo(
      box(".lt-description-list").width,
      0,
    )
  })

  it("has the amounts of a sum beside their labels at the end, also where the other values go under", () => {
    for (const inlineSize of ["14rem", "40rem"]) {
      mount(`<div style="inline-size: ${inlineSize}">
        <dl class="lt-description-list">
          <div id="rent"><dt>Crowbar, three nights</dt><dd data-align="end">EB 900</dd></div>
          <div id="total"><dt>Total</dt><dd data-align="end">EB 1,900</dd></div>
        </dl></div>`)

      const end = box(".lt-description-list").right
      for (const row of ["rent", "total"]) {
        expect(text(`#${row} dd`).right, inlineSize).toBeCloseTo(end, 0)
        expect(box(`#${row} dd`).top, inlineSize).toBeLessThan(
          box(`#${row} dt`).bottom,
        )
      }
    }
  })

  it("takes another width for the labels, and keeps the two beside each other in less room with it", () => {
    mount(
      order("18rem", 'style="--lt-description-list-label-width: 5rem"').replace(
        "Where the crew hands it over",
        "Delivery",
      ),
    )

    expect(box("#budget dt").width).toBeCloseTo(80, 0)
    expect(box("#budget dd").left).toBeGreaterThan(box("#budget dt").right)
  })

  it("leaves a <dl> without the class alone, and a list in a value has its own column", () => {
    mount(`<div style="inline-size: 40rem">
      <dl id="glossary"><div><dt>Signal</dt><dd id="plain">A value.</dd></div></dl>
      <dl class="lt-description-list"><div><dt>Crew</dt><dd>
        <dl class="lt-description-list" id="inner"><div><dt>Runner</dt><dd>Dead Pixel</dd></div></dl>
      </dd></div></dl>
    </div>`)

    expect(
      getComputedStyle(document.getElementById("plain") as Element).margin,
    ).toContain("40px")
    expect(box("#inner dd").left).toBeGreaterThanOrEqual(box("#inner").left)
  })

  it("sets the attributes from the builder function", () => {
    expect(descriptionList()).toEqual({ class: "lt-description-list" })
    expect(descriptionList({ variant: "divided" })).toEqual({
      class: "lt-description-list",
      "data-variant": "divided",
    })
  })

  it("has no accessibility violations, on the page and on a surface", async () => {
    mount(`${order("40rem")}
      <div style="background: var(--lt-color-neutral-surface)">
        <dl class="lt-description-list" data-variant="divided">
          <div><dt>Budget</dt><dd data-align="end">EB 5,000,000</dd></div>
        </dl>
      </div>`)
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})
