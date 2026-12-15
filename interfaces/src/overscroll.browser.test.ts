/// <reference path="./types/css.d.ts" />

/*
 * Scrolling on past the end of a box that scrolls inside an overlay must not
 * move the page behind it.
 *
 * A wheel turned over a box that is already at its end goes on to the page.
 * The term's card met it first: the word left the view and the card closed
 * while the reader was still in it (`term.css`). The dialog's body and the
 * popover's panel scroll the same way and had nothing against it, until
 * 2026-12-15.
 *
 * The browser scrolls only for input it got itself, so the wheel comes from
 * Playwright (`src/testing/wheel.ts`). The first two cases show, in each
 * engine, that the wheel reaches the page and whether `contain` stops it, so
 * the cases after them prove something.
 */

import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { server } from "vitest/browser"
import { defineLtPopover } from "./components/frame/popover/lt-popover"
import { popover } from "./components/frame/popover/popover"
import { defineLtSuggestion } from "./components/frame/suggestion/lt-suggestion"
import { suggestion } from "./components/frame/suggestion/suggestion"
import { mount, waitForPaint } from "./testing/a11y"
import { attr } from "./testing/markup"
import { wheelOver } from "./testing/wheel"

import "./tokens/tokens.css"
import "./components/frame/dialog/dialog.css"
import "./components/frame/popover/popover.css"
import "./components/frame/suggestion/suggestion.css"
import "./components/css/button/button.css"

/*
 * Undocumented: Playwright's wheel in Firefox scrolls the page on past a box
 * with `overscroll-behavior: contain` (Playwright 1.60.0, Firefox 150.0.2,
 * 2026-12-15, headless and with a window, also with
 * `layers.async-pan-zoom.enabled`). Not tried with a wheel in real Firefox.
 * Chromium and WebKit stop. In Firefox the overlay cases therefore read the
 * computed style, and the second control below goes red the day the wheel
 * stops there too, so this line can be taken away.
 */
const WHEEL_IGNORES_CONTAIN = server.browser === "firefox"

/** Tall enough that the page can scroll far below the overlay. */
const PAGE_BELOW = `<div style="block-size: 3000px"></div>`

const LINES = Array.from(
  { length: 40 },
  (_, i) => `<p>Line ${i + 1} of the crew's terms.</p>`,
).join("")

/**
 * Scrolls the box to its end, turns the wheel on over it, and says how far
 * the page moved.
 */
async function pastTheEnd(selector: string): Promise<number> {
  const box = document.querySelector(selector) as HTMLElement
  window.scrollTo(0, 0)
  box.scrollTop = box.scrollHeight
  await waitForPaint()
  // It scrolls at all, or the case proves nothing.
  expect(box.scrollTop).toBeGreaterThan(0)
  expect(window.scrollY).toBe(0)
  await wheelOver(selector, 400)
  return window.scrollY
}

/** The page behind stays where it was, as far as this engine can show. */
async function holdsThePage(selector: string): Promise<void> {
  if (WHEEL_IGNORES_CONTAIN) {
    const box = document.querySelector(selector) as HTMLElement
    expect(getComputedStyle(box).overscrollBehaviorY).toBe("contain")
    return
  }
  expect(await pastTheEnd(selector)).toBe(0)
}

describe("the wheel at the end of a box that scrolls", () => {
  it("goes on to the page when nothing holds it back", async () => {
    mount(`
      <div id="free" style="block-size: 120px; overflow-y: auto">${LINES}</div>
      ${PAGE_BELOW}
    `)
    expect(await pastTheEnd("#free")).toBeGreaterThan(0)
  })

  it("stays in the box with overscroll-behavior: contain", async () => {
    mount(`
      <div id="held" style="block-size: 120px; overflow-y: auto; overscroll-behavior: contain">${LINES}</div>
      ${PAGE_BELOW}
    `)
    const moved = await pastTheEnd("#held")
    if (WHEEL_IGNORES_CONTAIN) expect(moved).toBeGreaterThan(0)
    else expect(moved).toBe(0)
  })
})

describe("the dialog's body", () => {
  afterEach(() => {
    const d = document.getElementById("dialog") as HTMLDialogElement | null
    if (d?.open) d.close()
  })

  it("does not scroll the page behind when it is scrolled past its end", async () => {
    mount(`
      <dialog class="lt-dialog" id="dialog" aria-labelledby="dialog-title">
        <h2 class="lt-dialog__title" id="dialog-title">The crew's terms</h2>
        <div class="lt-dialog__body">${LINES}</div>
        <div class="lt-dialog__footer">
          <button class="lt-button" type="button">Close</button>
        </div>
      </dialog>
      ${PAGE_BELOW}
    `)
    ;(document.getElementById("dialog") as HTMLDialogElement).showModal()
    await holdsThePage("#dialog .lt-dialog__body")
  })

  it("scrolls the dialog itself under the wheel when the body is inside a form", async () => {
    // The body cannot scroll there, and Chromium held the wheel over it
    // when it had `contain` too, so the dialog did not move at all.
    mount(`
      <dialog class="lt-dialog" id="dialog" aria-labelledby="dialog-title">
        <h2 class="lt-dialog__title" id="dialog-title">The crew's terms</h2>
        <form method="dialog">
          <div class="lt-dialog__body">${LINES}</div>
        </form>
      </dialog>
      ${PAGE_BELOW}
    `)
    const d = document.getElementById("dialog") as HTMLDialogElement
    window.scrollTo(0, 0)
    d.showModal()
    await waitForPaint()
    expect(d.scrollTop).toBe(0)
    // The first line, which is in view: Playwright scrolls what it hovers
    // into view first, and the middle of the body is below the dialog.
    await wheelOver("#dialog .lt-dialog__body p:first-child", 400)
    expect(d.scrollTop).toBeGreaterThan(0)
  })

  it("does not scroll the page behind when the dialog scrolls itself", async () => {
    // With the body inside a form, it is not a direct child, the dialog
    // stays a block, and the dialog is what scrolls (`dialog.css`).
    mount(`
      <dialog class="lt-dialog" id="dialog" aria-labelledby="dialog-title">
        <h2 class="lt-dialog__title" id="dialog-title">The crew's terms</h2>
        <form method="dialog">
          <div class="lt-dialog__body">${LINES}</div>
          <div class="lt-dialog__footer">
            <button class="lt-button">Close</button>
          </div>
        </form>
      </dialog>
      ${PAGE_BELOW}
    `)
    ;(document.getElementById("dialog") as HTMLDialogElement).showModal()
    await holdsThePage("#dialog")
  })
})

describe("the suggestion's list", () => {
  beforeAll(() => {
    defineLtSuggestion()
  })

  it("does not scroll the page behind when it is scrolled past its end", async () => {
    const crews = Array.from({ length: 12 }, (_, i) => `crew-${i + 1}`)
    const box = suggestion({ id: "crew", keys: crews })
    mount(`
      <lt-suggestion>
        <label ${attr(box.label)}>Crew</label>
        <input ${attr(box.control)} name="crew">
        <ul ${attr(box.list)}>
          ${box.options.map((o, i) => `<li ${attr(o)}>Crew ${i + 1}</li>`).join("")}
        </ul>
        <p ${attr(box.empty)}>No matches</p>
        <span ${attr(box.status)}></span>
      </lt-suggestion>
      ${PAGE_BELOW}
    `)
    await customElements.whenDefined("lt-suggestion")
    await waitForPaint()
    const field = document.getElementById("crew") as HTMLInputElement
    field.focus()
    field.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    )
    await waitForPaint()
    const list = document.querySelector("[role='listbox']") as HTMLElement
    expect(list.matches(":popover-open")).toBe(true)
    list.id = "crews"
    await holdsThePage("#crews")
  })
})

describe("the popover's panel", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  it("does not scroll the page behind when it is scrolled past its end", async () => {
    const box = popover({ id: "panel" })
    mount(`
      <lt-popover ${attr(box.host)}>
        <button ${attr(box.trigger)} class="lt-button" id="trigger">Terms</button>
        <div ${attr(box.panel)}>${LINES}</div>
      </lt-popover>
      ${PAGE_BELOW}
    `)
    await customElements.whenDefined("lt-popover")
    ;(document.getElementById("trigger") as HTMLElement).click()
    await waitForPaint()
    expect(
      (document.getElementById("panel") as HTMLElement).matches(
        ":popover-open",
      ),
    ).toBe(true)
    await holdsThePage("#panel")
  })
})
