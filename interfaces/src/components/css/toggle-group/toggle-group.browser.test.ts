/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"
import { server, userEvent } from "vitest/browser"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { contrastRatio, rgb } from "../../../testing/color"
import { toggleGroup } from "./toggle-group"

import "../../../tokens/tokens.css"
import "./toggle-group.css"
import "../sr-only/sr-only.css"

describe("lt-toggle-group", () => {
  beforeEach(() => {
    mount(`
      <fieldset class="lt-toggle-group">
        <legend class="lt-sr-only">View</legend>
        <label class="lt-toggle-group__option" id="dry">
          <input type="radio" name="view" value="dry" checked /> Dry
        </label>
        <label class="lt-toggle-group__option" id="seasonal">
          <input type="radio" name="view" value="seasonal" /> Seasonal
        </label>
      </fieldset>
    `)
  })

  it("marks the selected option", () => {
    const selected = getComputedStyle(document.getElementById("dry") as Element)
    const unselected = getComputedStyle(
      document.getElementById("seasonal") as Element,
    )

    expect(selected.backgroundColor).not.toBe(unselected.backgroundColor)
  })

  it("is radio buttons underneath", () => {
    const seasonal = document.querySelector(
      "#seasonal input",
    ) as HTMLInputElement
    seasonal.click()

    // Arrow keys, FormData and "2 of 2" from the screen reader come for free
    // because the controls are real radio buttons.
    expect(seasonal.checked).toBe(true)
    expect(
      (document.querySelector("#dry input") as HTMLInputElement).checked,
    ).toBe(false)
  })

  it("keeps the radio button in the keyboard order", () => {
    const input = document.querySelector("#dry input") as HTMLInputElement
    const style = getComputedStyle(input)

    expect(style.display).not.toBe("none")
    expect(style.visibility).not.toBe("hidden")
  })

  it("sets the attributes from the builder function", () => {
    expect(toggleGroup()).toEqual({ class: "lt-toggle-group" })
    expect(toggleGroup.option).toBe("lt-toggle-group__option")
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("the focus ring on the selected option", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`is visible against the selected surface (${theme})`, async () => {
      mount(`
        <div data-theme="${theme}">
          <fieldset class="lt-toggle-group">
            <legend class="lt-sr-only">View</legend>
            <label class="lt-toggle-group__option">
              <input type="radio" name="view" value="dry" id="dry" checked /> Dry
            </label>
            <label class="lt-toggle-group__option">
              <input type="radio" name="view" value="seasonal" /> Seasonal
            </label>
          </fieldset>
        </div>`)
      // Focus from the keyboard, so `:focus-visible` applies. In a radio group
      // the focused option is always the selected one. Tab alone does not get
      // there in WebKit on macOS, where Tab skips radio buttons as in Safari,
      // so focus is set from code after the one key press. That counts as
      // keyboard focus in all three engines, as in the focus test.
      await userEvent.tab()
      const selected = document.getElementById("dry") as HTMLInputElement
      selected.focus()
      expect(document.activeElement).toBe(selected)
      await waitForPaint()

      const style = getComputedStyle(selected.closest("label") as Element)
      expect(style.outlineStyle).toBe("solid")
      // The ring used to be 1.23:1 in the light theme and 2.01:1 in the dark.
      expect(
        contrastRatio(rgb(style.outlineColor), rgb(style.backgroundColor)),
      ).toBeGreaterThanOrEqual(3)
    })
  }
})

/** Three options in one group, the first selected, in the given theme. */
function mountOptions(theme: "light" | "dark") {
  mount(`
    <div data-theme="${theme}">
      <fieldset class="lt-toggle-group">
        <legend class="lt-sr-only">View</legend>
        <label class="lt-toggle-group__option">
          <input type="radio" name="view" value="dry" id="dry" checked /> Dry
        </label>
        <label class="lt-toggle-group__option">
          <input type="radio" name="view" value="seasonal" id="seasonal" /> Seasonal
        </label>
        <label class="lt-toggle-group__option">
          <input type="radio" name="view" value="all" id="all" /> All
        </label>
      </fieldset>
    </div>`)
  return (id: string) => document.getElementById(id) as HTMLInputElement
}

/** The option's outline as drawn, and its contrast against the option. */
function ring(input: HTMLInputElement) {
  const style = getComputedStyle(input.closest("label") as Element)
  return {
    drawn:
      style.outlineStyle !== "none" &&
      Number.parseFloat(style.outlineWidth) > 0,
    contrast:
      contrastRatio(rgb(style.outlineColor), rgb(style.backgroundColor)) >= 3,
    style: style.outlineStyle,
    width: style.outlineWidth,
  }
}

describe("the focus ring after an arrow key", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`follows the arrow keys to the newly selected option (${theme})`, async () => {
      const option = mountOptions(theme)
      // Tab skips radio buttons in WebKit on macOS, so focus is set from code
      // after the one key press, as in the test above.
      await userEvent.tab()
      option("dry").focus()
      await waitForPaint()
      expect(ring(option("dry")).drawn, "ring before any arrow key").toBe(true)

      await userEvent.keyboard("{ArrowDown}")
      await waitForPaint()
      expect(option("seasonal").checked, "ArrowDown selected the next").toBe(
        true,
      )
      expect(document.activeElement, "focus").toBe(option("seasonal"))
      expect(ring(option("seasonal")), "ring after ArrowDown").toMatchObject({
        drawn: true,
        contrast: true,
      })

      await userEvent.keyboard("{ArrowUp}")
      await waitForPaint()
      expect(option("dry").checked, "ArrowUp selected the first").toBe(true)
      expect(document.activeElement, "focus").toBe(option("dry"))
      expect(ring(option("dry")), "ring after ArrowUp").toMatchObject({
        drawn: true,
        contrast: true,
      })
    })
  }

  // Safari does not focus a radio on a click, so only the other engines
  // can show what a click does to the ring.
  it.skipIf(server.browser === "webkit")(
    "is not drawn when the mouse selects an option",
    async () => {
      const option = mountOptions("light")
      await userEvent.click(option("seasonal").closest("label") as Element)
      await waitForPaint()

      expect(option("seasonal").checked, "the click selected it").toBe(true)
      expect(ring(option("seasonal")), "ring after a click").toMatchObject({
        drawn: false,
      })
    },
  )
})
