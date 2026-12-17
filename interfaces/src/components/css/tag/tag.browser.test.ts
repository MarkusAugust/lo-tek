/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { tag } from "./tag"

import "../../../tokens/tokens.css"
import "./tag.css"

describe("lt-tag", () => {
  beforeEach(() => {
    mount(`
      <span class="lt-tag" id="plain">cutter</span>
      <span class="lt-tag" data-variant="filled" id="filled">worm</span>
      <button class="lt-tag" data-selectable aria-pressed="true" id="selected" type="button">
        Cutter
      </button>
      <button class="lt-tag" data-selectable aria-pressed="false" id="unselected" type="button">
        Decoy
      </button>
    `)
  })

  it("distinguishes the selected from the unselected", () => {
    const selected = getComputedStyle(
      document.getElementById("selected") as Element,
    )
    const unselected = getComputedStyle(
      document.getElementById("unselected") as Element,
    )

    expect(selected.backgroundColor).not.toBe(unselected.backgroundColor)
    expect(selected.color).not.toBe(unselected.color)
  })

  it("distinguishes the selected from the unselected when both are disabled", () => {
    // The disabled rule gave both the same surface, edge and text, and a
    // reader could not see which of the disabled tags was chosen.
    const PROPS = [
      "color",
      "backgroundColor",
      "borderTopColor",
      "borderTopWidth",
      "boxShadow",
      "fontWeight",
      "textDecorationLine",
      "outlineStyle",
    ] as const
    for (const disabling of ["disabled", 'aria-disabled="true"']) {
      mount(`
        <button class="lt-tag" data-selectable aria-pressed="false" ${disabling} id="off" type="button">Cutter</button>
        <button class="lt-tag" data-selectable aria-pressed="true" ${disabling} id="on" type="button">Cutter</button>
      `)
      const look = (id: string) => {
        const style = getComputedStyle(document.getElementById(id) as Element)
        return PROPS.map((name) => style[name]).join(" | ")
      }
      expect(look("on"), disabling).not.toBe(look("off"))
    }
  })

  it("keeps a disabled tag's edge under the mouse", async () => {
    // The hover rule weighed more than the disabled one, so a tag that
    // could not be pressed got the edge of one that can.
    mount(`
      <button class="lt-tag" data-selectable aria-pressed="false" aria-disabled="true" id="aria" type="button">Worm</button>
      <button class="lt-tag" data-selectable aria-pressed="false" disabled id="native" type="button">Worm</button>
    `)
    for (const id of ["aria", "native"]) {
      const element = document.getElementById(id) as HTMLElement
      const still = getComputedStyle(element).borderTopColor
      await userEvent.hover(element, { force: true })
      await waitForPaint()
      expect(getComputedStyle(element).borderTopColor, id).toBe(still)
      await userEvent.unhover(element, { force: true })
    }
  })

  it("keeps the selectable tag a real button", () => {
    const selectable = document.getElementById("selected") as HTMLElement

    expect(selectable.tagName).toBe("BUTTON")
    expect(selectable.getAttribute("aria-pressed")).toBe("true")
  })

  it("sets the attributes from the builder function", () => {
    expect(tag()).toEqual({ class: "lt-tag" })
    expect(tag({ variant: "filled", selectable: true })).toEqual({
      class: "lt-tag",
      "data-variant": "filled",
      "data-selectable": "",
    })
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})
