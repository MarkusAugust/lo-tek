/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"
import { server, userEvent } from "vitest/browser"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { radio } from "./radio"

import "../../../tokens/tokens.css"
import "./radio.css"
import "../label/label.css"
import "../fieldset/fieldset.css"

describe("lt-radio", () => {
  beforeEach(() => {
    mount(`
      <fieldset class="lt-fieldset">
        <legend class="lt-legend">Lease length</legend>
        <div class="lt-radio-row">
          <input class="lt-radio" type="radio" id="post" name="delivery" checked />
          <label class="lt-label" for="post">One month</label>
        </div>
        <div class="lt-radio-row">
          <input class="lt-radio" type="radio" id="pickup" name="delivery" />
          <label class="lt-label" for="pickup">Six months</label>
        </div>
      </fieldset>
    `)
  })

  it("is round, unlike the checkbox", () => {
    const button = document.getElementById("post") as HTMLElement
    const radius = getComputedStyle(button).borderRadius

    expect(radius).toMatch(/50%|9999px/)
  })

  it("shows the dot only on the selected one", () => {
    const selected = getComputedStyle(
      document.getElementById("post") as Element,
    )
    const unselected = getComputedStyle(
      document.getElementById("pickup") as Element,
    )

    expect(selected.backgroundImage).toContain("radial-gradient")
    expect(unselected.backgroundImage).toBe("none")
  })

  it("keeps only one selected at a time within the same name", () => {
    const pickup = document.getElementById("pickup") as HTMLInputElement
    pickup.click()

    expect((document.getElementById("post") as HTMLInputElement).checked).toBe(
      false,
    )
    expect(pickup.checked).toBe(true)
  })

  it("sets the attributes from the builder function", () => {
    expect(radio()).toEqual({ class: "lt-radio", type: "radio" })
    expect(radio.row).toBe("lt-radio-row")
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

/** Three radios in one group, the first selected, in the given theme. */
function mountGroup(theme: "light" | "dark") {
  mount(`
    <div data-theme="${theme}">
      <fieldset class="lt-fieldset">
        <legend class="lt-legend">Lease length</legend>
        <div class="lt-radio-row">
          <input class="lt-radio" type="radio" id="one" name="lease" checked />
          <label class="lt-label" for="one">One month</label>
        </div>
        <div class="lt-radio-row">
          <input class="lt-radio" type="radio" id="six" name="lease" />
          <label class="lt-label" for="six">Six months</label>
        </div>
        <div class="lt-radio-row">
          <input class="lt-radio" type="radio" id="twelve" name="lease" />
          <label class="lt-label" for="twelve">Twelve months</label>
        </div>
      </fieldset>
    </div>`)
  return (id: string) => document.getElementById(id) as HTMLInputElement
}

/** The outline as drawn: a style other than none and a width above zero. */
function ring(el: Element) {
  const style = getComputedStyle(el)
  return {
    drawn:
      style.outlineStyle !== "none" &&
      Number.parseFloat(style.outlineWidth) > 0,
    style: style.outlineStyle,
    width: style.outlineWidth,
  }
}

describe("the focus ring on a radio", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`follows the arrow keys to the newly selected radio (${theme})`, async () => {
      const radio = mountGroup(theme)
      // Tab skips radio buttons in WebKit on macOS, as in Safari, so focus is
      // set from code after the one key press. That counts as keyboard focus
      // in all three engines.
      await userEvent.tab()
      radio("one").focus()
      await waitForPaint()
      expect(ring(radio("one")).drawn, "ring before any arrow key").toBe(true)

      await userEvent.keyboard("{ArrowDown}")
      await waitForPaint()
      expect(radio("six").checked, "ArrowDown selected the next").toBe(true)
      expect(document.activeElement, "focus").toBe(radio("six"))
      expect(ring(radio("six")), "ring after ArrowDown").toMatchObject({
        drawn: true,
      })

      await userEvent.keyboard("{ArrowUp}")
      await waitForPaint()
      expect(radio("one").checked, "ArrowUp selected the first").toBe(true)
      expect(document.activeElement, "focus").toBe(radio("one"))
      expect(ring(radio("one")), "ring after ArrowUp").toMatchObject({
        drawn: true,
      })
    })
  }

  // Safari does not focus a radio on a click, so only the other engines
  // can show what a click does to the ring.
  it.skipIf(server.browser === "webkit")(
    "is not drawn when the mouse selects a radio",
    async () => {
      const radio = mountGroup("light")
      await userEvent.click(radio("six"))
      await waitForPaint()

      expect(radio("six").checked, "the click selected it").toBe(true)
      expect(document.activeElement, "focus").toBe(radio("six"))
      expect(ring(radio("six")), "ring after a click").toMatchObject({
        drawn: false,
      })
    },
  )
})

describe("a larger radio", () => {
  /** The middle of the control and of the first line of its label. */
  const middles = (size: string) => {
    mount(`
      <div class="lt-radio-row" style="--lt-radio-size: ${size}">
        <input class="lt-radio" type="radio" id="large" />
        <label class="lt-label" for="large">Sealed</label>
      </div>
    `)
    const control = (
      document.getElementById("large") as HTMLElement
    ).getBoundingClientRect()
    const line = document.createRange()
    line.selectNodeContents(document.querySelector("label") as Element)
    const text = line.getBoundingClientRect()
    return control.top + control.height / 2 - (text.top + text.height / 2)
  }

  it("has its label beside it", () => {
    // A box for a dirty finger, at 32 pixels: the label stood five pixels
    // above the middle of the box.
    expect(Math.abs(middles("32px"))).toBeLessThanOrEqual(1)
    expect(Math.abs(middles("48px"))).toBeLessThanOrEqual(1)
  })

  it("does not move the label at the size it has by default", () => {
    middles("var(--lt-spacing-5)")
    const row = document.querySelector(".lt-radio-row") as HTMLElement
    const label = document.querySelector("label") as HTMLElement
    expect(label.getBoundingClientRect().top).toBe(
      row.getBoundingClientRect().top,
    )
  })
})
