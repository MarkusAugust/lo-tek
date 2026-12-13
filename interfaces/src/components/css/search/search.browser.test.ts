/// <reference path="../../../types/css.d.ts" />

import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { search } from "./search"

import "../../../tokens/tokens.css"
import "./search.css"
import "../button/button.css"
import "../label/label.css"
import "../sr-only/sr-only.css"

describe("lt-search", () => {
  beforeEach(() => {
    mount(`
      <form class="lt-search-row" role="search">
        <label class="lt-label lt-sr-only" for="search">Search breakers</label>
        <input class="lt-input lt-search" type="search" id="search" name="q"
          placeholder="Search breakers" />
        <button class="lt-button" type="submit">Search</button>
      </form>
    `)
  })

  it("is an lt-input with room for the icon", () => {
    const field = document.getElementById("search") as HTMLElement
    const style = getComputedStyle(field)

    expect(field.classList.contains("lt-input")).toBe(true)
    expect(style.backgroundImage).toContain("svg")
    expect(Number.parseFloat(style.paddingInlineStart)).toBeGreaterThan(24)
  })

  it("uses type=search, so the browser gives a clear button and a search keyboard", () => {
    const field = document.getElementById("search") as HTMLInputElement

    expect(field.type).toBe("search")
  })

  it("sets both classes from the builder function", () => {
    expect(search()).toEqual({
      class: "lt-input lt-search",
      type: "search",
    })
    expect(search({ state: "invalid" })).toMatchObject({
      "data-state": "invalid",
      "aria-invalid": "true",
    })
    expect(search.row).toBe("lt-search-row")
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("lt-search-row in a narrow column", () => {
  // The row never wrapped. With 200 % text at 320 pixels the field stopped
  // at its padding and the page became wider than the window. It wraps now
  // only where it overflowed, and is unchanged everywhere else.
  afterEach(() => {
    document.documentElement.style.fontSize = ""
  })

  const row = (id: string, style = "") => `
    <div style="inline-size: var(--width)">
      <form class="lt-search-row" role="search" id="${id}" style="${style}">
        <label class="lt-label lt-sr-only" for="${id}-q">Search breakers</label>
        <input class="lt-input lt-search" type="search" id="${id}-q" name="q"
          placeholder="Search breakers" style="${style ? "flex: 1 1 auto" : ""}" />
        <button class="lt-button" type="submit">Search</button>
      </form>
    </div>`

  /** The row as it is, and as it was built before it could wrap. */
  async function rows(width: number, text: string) {
    document.documentElement.style.fontSize = text
    const surface = mount(row("now") + row("before", "flex-wrap: nowrap"))
    surface.style.setProperty("--width", `${width}px`)
    await waitForPaint()
    const measure = (id: string) => {
      const form = document.getElementById(id) as HTMLElement
      const field = document.getElementById(`${id}-q`) as HTMLElement
      const button = form.querySelector("button") as HTMLElement
      return {
        overflows: form.scrollWidth > form.clientWidth + 0.5,
        lines:
          button.getBoundingClientRect().top >
          field.getBoundingClientRect().bottom - 1
            ? 2
            : 1,
        field: Math.round(field.getBoundingClientRect().width),
      }
    }
    return { now: measure("now"), before: measure("before") }
  }

  for (const [width, text] of [
    [120, "100%"],
    [240, "200%"],
    [260, "200%"],
  ] as const)
    it(`wraps where it ran out of a ${width} pixel column, ${text} text`, async () => {
      const { now, before } = await rows(width, text)
      expect(before.overflows, "the row did not overflow before").toBe(true)
      expect(now.overflows).toBe(false)
      expect(now.lines).toBe(2)
    })

  for (const [width, text] of [
    [200, "100%"],
    [320, "100%"],
    [480, "100%"],
    [440, "200%"],
    [400, "200%"],
    [480, "200%"],
  ] as const)
    it(`is unchanged in a ${width} pixel column that it fits, ${text} text`, async () => {
      const { now, before } = await rows(width, text)
      expect(before.overflows).toBe(false)
      expect(now).toEqual(before)
    })

  // A label of several words. The button wrapped it over two lines while
  // the field still had room, even at 1280 pixels, since both shrank
  // together. It keeps it on one line now, and the field is narrower.
  for (const width of [1280, 375, 320])
    it(`keeps a button of several words on one line in a ${width} pixel column`, async () => {
      document.documentElement.style.fontSize = ""
      const surface = mount(`
        <div style="inline-size: ${width}px">
          <form class="lt-search-row" role="search">
            <label class="lt-label lt-sr-only" for="words">Find a breaker</label>
            <input class="lt-input lt-search" type="search" id="words" name="q" />
            <button class="lt-button" type="submit">Find a breaker by name</button>
          </form>
        </div>`)
      await waitForPaint()
      const form = surface.querySelector("form") as HTMLElement
      const field = form.querySelector("input") as HTMLElement
      const button = form.querySelector("button") as HTMLElement
      const lineHeight = Number.parseFloat(getComputedStyle(button).lineHeight)

      expect(form.scrollWidth).toBeLessThanOrEqual(form.clientWidth + 0.5)
      expect(
        button.getBoundingClientRect().height,
        "the label wrapped",
      ).toBeLessThan(lineHeight * 2)
      expect(
        button.getBoundingClientRect().top,
        "the button went under the field",
      ).toBeLessThan(field.getBoundingClientRect().bottom)
    })
})
