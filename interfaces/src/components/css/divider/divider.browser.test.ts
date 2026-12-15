/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { divider } from "./divider"

import "../../../tokens/tokens.css"
import "./divider.css"

describe("lt-divider", () => {
  beforeEach(() => {
    mount(`
      <p>The recovery order has been registered.</p>
      <hr class="lt-divider" id="default" />
      <p>The appraisal follows within three days.</p>
      <hr class="lt-divider" data-variant="strong" id="strong" />
      <hr class="lt-divider" data-variant="subtle" id="subtle" aria-hidden="true" />
    `)
  })

  /*
   * The line is the top border of a box 1 px tall. Drawn as a 1 px box
   * painted by its background, VoiceOver left the separator out: it went
   * from the paragraph before to the one after without a break. With a
   * border it says "horizontal separator". The browser's own border on the
   * other three sides goes.
   */
  it.each([
    "default",
    "strong",
    "subtle",
  ])("draws the %s line as a 1 px border, and nothing else", (id) => {
    const style = getComputedStyle(document.getElementById(id) as Element)

    expect(style.borderTopStyle).toBe("solid")
    expect(style.borderTopWidth).toBe("1px")
    const line = document.getElementById(id) as HTMLElement
    expect(line.getBoundingClientRect().height).toBe(1)
    expect(line.clientHeight).toBe(0)
    expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)")
    for (const side of ["Right", "Bottom", "Left"] as const)
      expect(style[`border${side}Width`], side).toBe("0px")
  })

  it("draws the line on the side the block starts in a vertical writing mode", () => {
    mount(`<div style="writing-mode: vertical-rl; block-size: 10rem">
      <hr class="lt-divider" id="vertical" />
    </div>`)
    const style = getComputedStyle(
      document.getElementById("vertical") as Element,
    )

    expect(style.borderRightWidth).toBe("1px")
    expect(style.borderTopWidth).toBe("0px")
    const line = document.getElementById("vertical") as HTMLElement
    expect(line.getBoundingClientRect().width).toBe(1)
    expect(line.clientWidth).toBe(0)
  })

  it.each([
    "display: flex; flex-direction: column",
    "display: flex; flex-direction: column; align-items: center",
    "display: grid",
    "display: grid; justify-items: start",
  ])("fills the width of a parent with %s", (layout) => {
    // The browser's auto margins on the sides win over stretch in flex, and
    // the line was 0 pixels wide. The documentation page showed no line.
    mount(`
      <div id="parent" style="${layout}; inline-size: 20rem">
        <p>The recovery order has been registered.</p>
        <hr class="lt-divider" id="in-parent" />
        <p>The appraisal follows within three days.</p>
      </div>
    `)
    const parent = document.getElementById("parent") as Element
    const line = document.getElementById("in-parent") as Element

    expect(line.getBoundingClientRect().width).toBe(
      parent.getBoundingClientRect().width,
    )
  })

  it("gives each variant its own strength", () => {
    const colours = ["default", "strong", "subtle"].map(
      (id) =>
        getComputedStyle(document.getElementById(id) as Element).borderTopColor,
    )

    expect(new Set(colours).size).toBe(3)
  })

  it("sets the attributes from the builder function", () => {
    expect(divider()).toEqual({ class: "lt-divider" })
    expect(divider({ variant: "strong" })).toEqual({
      class: "lt-divider",
      "data-variant": "strong",
    })
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})
