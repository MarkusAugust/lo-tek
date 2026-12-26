/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { pixel } from "../../../testing/pixel"
import { skeleton } from "./skeleton"

import "../../../tokens/tokens.css"
import "./skeleton.css"

describe("lt-skeleton", () => {
  beforeEach(() => {
    mount(`
      <p role="status">Loading the sector map</p>
      <div class="lt-skeleton" data-variant="circle" id="circle" aria-hidden="true"></div>
      <div class="lt-skeleton" data-variant="text" id="text" aria-hidden="true"></div>
      <div class="lt-skeleton" id="block" aria-hidden="true"></div>
    `)
  })

  it("is round in the circle variant", () => {
    const circle = getComputedStyle(
      document.getElementById("circle") as Element,
    )

    expect(circle.borderRadius).toMatch(/50%|9999px/)
  })

  // A text line as low as the letters, stacked under another, was a third
  // shorter than the paragraph that took its place, and the page jumped
  // when the text came. The line takes the height of a line of text, and
  // the bar in it is as thick as before.
  it("takes the height of a line of text in the text variant", async () => {
    mount(`
      <div class="lt-skeleton" data-variant="text" id="line" aria-hidden="true" style="--lt-skeleton-animation: none"></div>
      <p id="paragraph" style="margin: 0; font-size: var(--lt-font-size-m); line-height: var(--lt-line-height-default)">Sector 9</p>
    `)
    const line = document.getElementById("line") as HTMLElement
    const paragraph = document.getElementById("paragraph") as HTMLElement
    await waitForPaint()

    const height = line.getBoundingClientRect().height
    expect(height).toBeCloseTo(paragraph.getBoundingClientRect().height, 1)
    // The bar is as thick as the letters: the page shows over and under it.
    const page = await pixel(document.body, 0.99, 0.01)
    const gap =
      (height - Number.parseFloat(getComputedStyle(paragraph).fontSize)) / 2
    expect(await pixel(line, 0.5, (gap - 1.5) / height)).toEqual(page)
    expect(await pixel(line, 0.5, (height - gap + 1.5) / height)).toEqual(page)
    expect(await pixel(line, 0.5, 0.5)).not.toEqual(page)
  })

  // A page that wants no shimmer turns it off, and the surface is then
  // even all the way, with no highlight standing still in it.
  it("stops the shimmer with --lt-skeleton-animation: none", async () => {
    mount(
      `<div class="lt-skeleton" id="still" aria-hidden="true" style="--lt-skeleton-animation: none; inline-size: 200px"></div>`,
    )
    const still = document.getElementById("still") as HTMLElement
    await waitForPaint()

    expect(getComputedStyle(still).animationName).toBe("none")
    const colours = await Promise.all(
      [0.1, 0.5, 0.9].map((x) => pixel(still, x)),
    )
    expect(colours[1]).toEqual(colours[0])
    expect(colours[2]).toEqual(colours[0])
  })

  it("applies --lt-skeleton-radius to the text lines too", () => {
    // The text variant had a fixed radius and did not read the variable.
    for (const id of ["text", "block"]) {
      const element = document.getElementById(id) as HTMLElement
      element.style.setProperty("--lt-skeleton-radius", "20px")
      expect(getComputedStyle(element).borderTopLeftRadius, id).toBe("20px")
    }
  })

  it("stays out of the accessibility tree", () => {
    // A row of empty boxes read aloud is worse than silence. The wait is
    // announced in one place, in the element with role="status".
    for (const shape of document.querySelectorAll(".lt-skeleton")) {
      expect(shape.getAttribute("aria-hidden")).toBe("true")
    }
  })

  it("sets aria-hidden from the builder function", () => {
    expect(skeleton()).toEqual({ class: "lt-skeleton", "aria-hidden": "true" })
    expect(skeleton({ variant: "text" })).toEqual({
      class: "lt-skeleton",
      "data-variant": "text",
      "aria-hidden": "true",
    })
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})
