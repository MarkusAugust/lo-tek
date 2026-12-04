/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"
import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { color, contrastRatio, rgb } from "../../../testing/color"
import { button } from "./button"

import "../../../tokens/tokens.css"
import "../icon/icon.css"
import "../spinner/spinner.css"
import "../table/table.css"
import "./button.css"

function css(id: string) {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLElement)) {
    throw new Error(`Missing element #${id}`)
  }

  return getComputedStyle(element)
}

describe("lt-button variants", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <button id="primary" class="lt-button">Primary</button>
      <button id="secondary" class="lt-button" data-variant="secondary">Secondary</button>
      <button id="ghost" class="lt-button" data-variant="ghost">Ghost</button>
      <button id="danger" class="lt-button" data-variant="danger">Danger</button>
      <button id="disabled" class="lt-button" disabled>Disabled</button>
    `
  })

  it("applies primary defaults", () => {
    const primary = css("primary")

    expect(primary.backgroundColor).toBe(color("--lt-color-accent-fill"))
    expect(primary.borderTopColor).toBe(color("--lt-color-accent-fill"))
    expect(primary.color).toBe(color("--lt-color-accent-content"))
  })

  it("applies secondary variant styles", () => {
    const secondary = css("secondary")

    expect(secondary.backgroundColor).toBe("rgba(0, 0, 0, 0)")
    expect(secondary.borderTopColor).toBe(color("--lt-color-accent-border"))
    expect(secondary.color).toBe(color("--lt-color-accent-text"))
  })

  it("applies ghost variant styles", () => {
    const ghost = css("ghost")

    expect(ghost.backgroundColor).toBe("rgba(0, 0, 0, 0)")
    expect(ghost.borderTopColor).toBe("rgba(0, 0, 0, 0)")
    expect(ghost.color).toBe(color("--lt-color-accent-text"))
  })

  it("applies danger variant styles", () => {
    const danger = css("danger")

    expect(danger.backgroundColor).toBe(color("--lt-color-danger-surface"))
    expect(danger.borderTopColor).toBe(color("--lt-color-danger-text"))
    expect(danger.color).toBe(color("--lt-color-danger-text"))
  })

  it("applies disabled styles", () => {
    const disabled = css("disabled")

    expect(disabled.backgroundColor).toBe(color("--lt-color-disabled-surface"))
    expect(disabled.borderTopColor).toBe(color("--lt-color-disabled-surface"))
    expect(disabled.color).toBe(color("--lt-color-disabled-text"))
    // The cursor only shows if the pointer hits the element
    expect(disabled.pointerEvents).toBe("auto")
  })
})

describe("lt-button accessibility", () => {
  it("has enough contrast in every variant", async () => {
    mount(`
      <button class="lt-button">Order the job</button>
      <button class="lt-button" data-variant="secondary">Save draft</button>
      <button class="lt-button" data-variant="ghost">Attach floor plans</button>
      <button class="lt-button" data-variant="danger">Cancel the job</button>
      <button class="lt-button" disabled>Order the job</button>
      <a class="lt-button" href="/jobs">Back to open jobs</a>
    `)

    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("lt-button disabled", () => {
  it("shows the not-allowed cursor, and is actually hit by the mouse", () => {
    mount(`<button class="lt-button" disabled>Off</button>`)

    const element = document.querySelector("button") as HTMLElement
    const rect = element.getBoundingClientRect()

    expect(getComputedStyle(element).cursor).toBe("not-allowed")

    // cursor has no effect if the pointer does not hit the element. All of
    // these had pointer-events: none, so the cursor was never shown.
    expect(
      document.elementFromPoint(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
      ),
    ).toBe(element)
  })
})

const ICON = `<svg class="lt-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" /></svg>`

/** Width and height, as the user sees them. */
function size(id: string) {
  const { width, height } = (
    document.getElementById(id) as HTMLElement
  ).getBoundingClientRect()
  return [width, height].map((n) => Math.round(n * 10) / 10)
}

describe("lt-button sizes", () => {
  it("is 32 pixels high when small, with smaller text, as any element", () => {
    mount(`
      <button class="lt-button" data-size="small" id="button">Open</button>
      <a class="lt-button" data-size="small" href="#" id="link">Open</a>
      <input class="lt-button" data-size="small" type="submit" value="Open" id="input" />
      <button class="lt-button" id="medium">Open</button>
    `)

    for (const id of ["button", "link", "input"]) {
      expect(size(id)[1], id).toBe(32)
      expect(
        Number.parseFloat(css(id).fontSize),
        `the text in ${id}`,
      ).toBeLessThan(Number.parseFloat(css("medium").fontSize))
    }
  })

  it("stays 32 pixels high with the theme's own border and line height", () => {
    mount(`
      <div style="--lt-button-border-width: 2px; --lt-button-line-height: 1.25">
        <button class="lt-button" data-size="small" id="small">Open</button>
      </div>
    `)

    expect(size("small")[1]).toBe(32)
  })

  it("lets --lt-button-padding decide the room in a small button too", () => {
    mount(`
      <button class="lt-button" data-size="small" id="small"
        style="--lt-button-padding: 1px 2px">Open</button>
    `)

    expect(css("small").padding).toBe("1px 2px")
  })

  it("is a square when it only has an icon, in both sizes", () => {
    mount(`
      <button class="lt-button" data-icon-only aria-label="Add" id="medium">${ICON}</button>
      <button class="lt-button" data-icon-only data-size="small" aria-label="Add" id="small">${ICON}</button>
      <a class="lt-button" data-icon-only href="#" aria-label="Add" id="link">${ICON}</a>
    `)

    expect(size("medium")).toEqual([42, 42])
    expect(size("small")).toEqual([32, 32])
    expect(size("link")).toEqual([42, 42])
  })

  it("is as high as the button with text beside it, also with the theme's own border and line height", () => {
    mount(`
      <div style="display: flex; align-items: start; --lt-button-border-width: 3px; --lt-button-line-height: 1.25">
        <button class="lt-button" id="text">Open</button>
        <button class="lt-button" data-icon-only aria-label="Add" id="icon">${ICON}</button>
      </div>
    `)

    expect(size("icon")).toEqual([size("text")[1], size("text")[1]])
  })

  it("keeps the square with a spinner in it, in a narrow row and in a table with less room in its buttons", () => {
    mount(`
      <div style="display: flex; inline-size: 6rem">
        <span style="flex: 1 0 auto">Deck firmware, dumped</span>
        <button class="lt-button" data-icon-only aria-label="Add" id="squeezed">${ICON}</button>
      </div>
      <button class="lt-button" data-icon-only aria-label="Add" id="spinner">
        <span class="lt-spinner" aria-hidden="true"></span>
      </button>
      <button class="lt-button" data-icon-only data-size="small" aria-label="Add" id="small-spinner">
        <span class="lt-spinner" aria-hidden="true"></span>
      </button>
      <table class="lt-table" style="--lt-button-padding: 1px 30px"><tbody><tr><td>
        <button class="lt-button" data-icon-only data-size="small" aria-label="Add" id="in-table">${ICON}</button>
      </td></tr></tbody></table>
    `)

    expect(size("squeezed")).toEqual([42, 42])
    expect(size("spinner")).toEqual([42, 42])
    expect(size("small-spinner")).toEqual([32, 32])
    expect(size("in-table")).toEqual([32, 32])
  })

  it("stands on line with a button with text, where there is no flex row", () => {
    const pair = (id: string, attributes: string, inside: string) => `
      <button class="lt-button" ${attributes} id="${id}-text">Open</button>
      <button class="lt-button" data-icon-only ${attributes} aria-label="Add" id="${id}-icon">${inside}</button>`
    const spinner = `<span class="lt-spinner" data-size="small" aria-hidden="true"></span>`
    mount(`
      <p>${pair("medium", "", ICON)}</p>
      <p>${pair("small", 'data-size="small"', ICON)}</p>
      <p>${pair("spinner", 'data-size="small"', spinner)}</p>
      <table class="lt-table"><tbody><tr>
        <td>${pair("cell", 'data-size="small"', ICON)}</td>
      </tr></tbody></table>
    `)

    const top = (id: string) =>
      (document.getElementById(id) as HTMLElement).getBoundingClientRect().top
    for (const id of ["medium", "small", "spinner", "cell"])
      expect(Math.abs(top(`${id}-icon`) - top(`${id}-text`)), id).toBeLessThan(
        0.1,
      )
  })

  it("has the icon in the middle of the square", () => {
    mount(`
      <button class="lt-button" data-icon-only aria-label="Add" id="medium">${ICON}</button>
      <button class="lt-button" data-icon-only data-size="small" aria-label="Add" id="small">${ICON}</button>
    `)

    for (const id of ["medium", "small"]) {
      const box = document.getElementById(id) as HTMLElement
      const outer = box.getBoundingClientRect()
      const inner = (
        box.querySelector("svg") as SVGSVGElement
      ).getBoundingClientRect()
      const off = [
        outer.x + outer.width / 2 - (inner.x + inner.width / 2),
        outer.y + outer.height / 2 - (inner.y + inner.height / 2),
      ]
      for (const distance of off)
        expect(Math.abs(distance), id).toBeLessThan(0.6)
    }
  })

  it("sets the attributes from the builder function", () => {
    expect(button({ size: "medium" })).toEqual({ class: "lt-button" })
    expect(button({ variant: "ghost", size: "small", iconOnly: true })).toEqual(
      {
        class: "lt-button",
        "data-variant": "ghost",
        "data-size": "small",
        "data-icon-only": "",
      },
    )
  })
})

describe("lt-button pressed", () => {
  const VARIANTS = ["primary", "secondary", "ghost", "danger"] as const

  const pair = (variant: string, attributes = "") =>
    ["true", "false"]
      .map(
        (pressed) => `
          <button class="lt-button" ${variant === "primary" ? "" : `data-variant="${variant}"`}
            aria-pressed="${pressed}" id="${variant}-${pressed}" ${attributes}>Bold</button>`,
      )
      .join("")

  /**
   * The ring drawn inside the edge, or the surface when there is none. A
   * transparent surface is the page's.
   */
  const mark = (id: string) => {
    const style = css(id)
    if (style.boxShadow !== "none") return rgb(style.boxShadow)
    const surface = rgb(style.backgroundColor)
    return surface.a === 0
      ? rgb(getComputedStyle(document.body).backgroundColor)
      : surface
  }

  for (const theme of ["light", "dark"]) {
    for (const variant of VARIANTS) {
      it(`can be told from one that is not, ${variant} in the ${theme} theme`, () => {
        mount(pair(variant))
        document.documentElement.dataset.theme = theme
        try {
          // 3:1, what WCAG 1.4.11 asks of what tells a state apart, so it is
          // seen without seeing the hue.
          expect(
            contrastRatio(mark(`${variant}-true`), mark(`${variant}-false`)),
          ).toBeGreaterThanOrEqual(3)
        } finally {
          delete document.documentElement.dataset.theme
        }
      })
    }
  }

  it("does not change its size when it is pressed", () => {
    for (const variant of VARIANTS) {
      for (const attributes of ["", 'data-size="small"', "data-icon-only"]) {
        mount(pair(variant, attributes))
        expect(size(`${variant}-true`), `${variant} ${attributes}`).toEqual(
          size(`${variant}-false`),
        )
      }
    }
  })

  it("looks disabled when it is, and still shows that it is pressed", () => {
    for (const variant of VARIANTS) {
      for (const off of ["disabled", 'aria-disabled="true"']) {
        mount(pair(variant, off))
        const pressed = css(`${variant}-true`)
        const not = css(`${variant}-false`)

        expect(pressed.backgroundColor, variant).toBe(
          color("--lt-color-disabled-surface"),
        )
        expect(pressed.color, variant).toBe(color("--lt-color-disabled-text"))
        expect(pressed.boxShadow, variant).not.toBe(not.boxShadow)
      }
    }
  })

  it("has enough contrast in every variant", async () => {
    mount(VARIANTS.map((variant) => pair(variant)).join(""))

    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})
