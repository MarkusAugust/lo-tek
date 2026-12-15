/// <reference path="../../../types/css.d.ts" />

/*
 * An open panel while its button is scrolled out of view.
 *
 * The panel lies in the top layer and is placed against the button on every
 * scroll, so nothing around the button clips it. When the button was
 * scrolled out of a box with `overflow: auto`, the panel stood over what lay
 * above the box, and when the page was scrolled past the button, `place()`
 * held the panel at the top of the window. This happened in Chromium,
 * Firefox and WebKit, also with `server-controlled`.
 *
 * Out of view is no part of the button to be seen. A button half cut off by
 * the edge of its box is still in view, and its panel is shown. The panel is
 * only not seen while the button is out of view: it is still open, so what
 * the server or the user opened is not closed by a scroll, no event is sent,
 * and the focus stays where it was. Closing would move the focus to the
 * button, and the browser would scroll back what the reader scrolled.
 */

import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import { mount, waitForPaint } from "../../../testing/a11y"
import { attr } from "../../../testing/markup"
import { morph } from "../../../testing/update"
import { defineLtPopover, type LtPopover } from "./lt-popover"
import { popover } from "./popover"

import "../../../tokens/tokens.css"
import "./popover.css"
import "../../css/button/button.css"

const BOX = popover({ id: "panel" })

async function settled() {
  await customElements.whenDefined("lt-popover")
  await waitForPaint()
  await waitForPaint()
  await waitForPaint()
}

function parts() {
  return {
    host: document.querySelector("lt-popover") as LtPopover,
    trigger: document.getElementById("trigger") as HTMLElement,
    panel: document.getElementById("panel") as HTMLElement,
    action: document.getElementById("action") as HTMLElement,
  }
}

/** The button in a box that scrolls, with a button above the box. */
function inBox(host = ""): string {
  return `
    <button class="lt-button" type="button" id="above">Above the box</button>
    <div id="box" style="block-size: 150px; overflow: auto; margin-block-start: 2rem; border: 1px solid">
      <div style="block-size: 60px"></div>
      <lt-popover ${attr(BOX.host)} ${host}>
        <button ${attr(BOX.trigger)} class="lt-button" id="trigger">Actions</button>
        <div ${attr(BOX.panel)}>
          <button class="lt-button" type="button" id="action">Archive</button>
          <p id="text">Archived posts are kept for a year.</p>
          <button class="lt-button" type="button" id="second">Delete</button>
        </div>
      </lt-popover>
      <div style="block-size: 400px"></div>
    </div>
    <div style="block-size: 200vh"></div>`
}

/** Seen and pressed where it stands: the middle of the element is the element. */
function seen(element: HTMLElement): boolean {
  const box = element.getBoundingClientRect()
  if (box.width === 0 || box.height === 0) return false
  const at = document.elementFromPoint(
    (box.left + box.right) / 2,
    (box.top + box.bottom) / 2,
  )
  return at !== null && (at === element || element.contains(at))
}

/** The events the host sent since the panel was opened. */
let toggles: boolean[] = []

/** Open as the server, the app and the screen reader know it, whatever is seen. */
function stillOpen(focused: HTMLElement): string[] {
  const { host, trigger, panel } = parts()
  const faults: string[] = []
  if (!host.open) faults.push("the host lost `open`")
  if (!panel.matches(":popover-open")) faults.push("the popover is closed")
  if (trigger.getAttribute("aria-expanded") !== "true")
    faults.push(`aria-expanded is ${trigger.getAttribute("aria-expanded")}`)
  // `visibility: hidden` and `display: none` take the panel from the
  // screen reader as well.
  if (!panel.checkVisibility({ visibilityProperty: true }))
    faults.push("the panel is hidden from the screen reader too")
  if (document.activeElement !== focused)
    faults.push(
      `the focus moved to ${document.activeElement?.id || document.activeElement?.tagName}`,
    )
  if (toggles.length > 0) faults.push(`popover-toggle was sent: ${toggles}`)
  return faults
}

/** The button's place against the box and the window, for the messages. */
function where(): string {
  const button = parts().trigger.getBoundingClientRect()
  const box = document.getElementById("box")?.getBoundingClientRect()
  return `the button from ${Math.round(button.top)} to ${Math.round(button.bottom)}, the box from ${Math.round(box?.top ?? 0)} to ${Math.round(box?.bottom ?? 0)}, the window ${window.innerHeight} high`
}

/** Opened with a press on the button, or by the server with `open`. */
async function openInBox(by: "press" | "server" = "press") {
  mount(inBox(by === "server" ? "open server-controlled" : ""))
  await settled()
  if (by === "press") await userEvent.click(parts().trigger)
  await settled()
  toggles = []
  parts().host.addEventListener("popover-toggle", (event) => {
    toggles.push((event as CustomEvent<{ open: boolean }>).detail.open)
  })
  expect(seen(parts().panel), "the panel is not seen when it opens").toBe(true)
}

/** Scrolls the box until the button's bottom edge is `edge` pixels below the box's top. */
async function scrollBoxTo(edge: number) {
  const box = document.getElementById("box") as HTMLElement
  const inner = box.getBoundingClientRect().top + box.clientTop
  box.scrollTop += parts().trigger.getBoundingClientRect().bottom - inner - edge
  await settled()
}

describe("the open panel is not seen while its button is out of view", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  afterEach(() => {
    window.scrollTo(0, 0)
  })

  for (const by of ["press", "server"] as const)
    it(`is not seen while the button is scrolled out of its box, and is still open, opened by ${by}`, async () => {
      await openInBox(by)
      const focused = document.activeElement as HTMLElement
      await scrollBoxTo(-10)

      expect(seen(parts().panel), `the panel is seen, ${where()}`).toBe(false)
      expect(stillOpen(focused).join("; ")).toBe("")
    })

  it("is seen again under the button when the button is scrolled back into its box", async () => {
    await openInBox()
    await scrollBoxTo(-10)
    expect(seen(parts().panel), `the panel is seen, ${where()}`).toBe(false)

    const box = document.getElementById("box") as HTMLElement
    box.scrollTop = 0
    await settled()

    const { trigger, panel } = parts()
    expect(seen(panel), `the panel is not seen, ${where()}`).toBe(true)
    expect(
      Math.round(
        panel.getBoundingClientRect().top -
          trigger.getBoundingClientRect().bottom,
      ),
      "the panel does not stand under the button",
    ).toBeLessThanOrEqual(8)
  })

  it("is seen while part of the button is still in its box", async () => {
    await openInBox()
    const focused = document.activeElement as HTMLElement
    // The button's bottom 10 pixels are inside the box, the rest above it.
    await scrollBoxTo(10)

    expect(seen(parts().panel), `the panel is not seen, ${where()}`).toBe(true)
    expect(stillOpen(focused).join("; ")).toBe("")
  })

  it("is seen while the focus is in it, and scrolls nothing back", async () => {
    await openInBox()
    parts().action.focus()
    await settled()
    await scrollBoxTo(-10)
    const box = document.getElementById("box") as HTMLElement
    const scrolled = box.scrollTop

    // A key press acts on what has the focus, so the reader must see it.
    expect(seen(parts().panel), `the panel is not seen, ${where()}`).toBe(true)
    expect(stillOpen(parts().action).join("; ")).toBe("")
    expect(box.scrollTop, "the box was scrolled back").toBe(scrolled)
  })

  it("is seen when Tab moves the focus into it while the button is out of view", async () => {
    await openInBox()
    parts().trigger.focus()
    // WebKit scrolls to what got the focus at the next frame, after the
    // scroll below.
    await settled()
    await scrollBoxTo(-10)
    expect(seen(parts().panel), `the panel is seen, ${where()}`).toBe(false)

    await userEvent.tab()
    await settled()

    const { panel } = parts()
    const active = document.activeElement
    if (active instanceof HTMLElement && panel.contains(active))
      expect(
        seen(panel),
        `the focus is on ${active.id}, which nobody sees`,
      ).toBe(true)
  })

  it("stays seen when a press on text in it takes the focus nowhere", async () => {
    await openInBox()
    parts().action.focus()
    await settled()
    await scrollBoxTo(-10)

    // The press moves the focus to the page. Hidden then, the release
    // landed on what lay under the panel, and the panel closed.
    await userEvent.click(document.getElementById("text") as HTMLElement)
    await settled()

    expect(parts().host.open, "the popover closed").toBe(true)
    expect(seen(parts().panel), `the panel is not seen, ${where()}`).toBe(true)
  })

  it("lets a press reach another action in it", async () => {
    await openInBox()
    parts().action.focus()
    await settled()
    await scrollBoxTo(-10)
    const second = document.getElementById("second") as HTMLElement
    let pressed = false
    second.addEventListener("click", () => {
      pressed = true
    })

    // WebKit gives a pressed button no focus, so this is the same as above.
    await userEvent.click(second)
    await settled()

    expect(
      pressed,
      `no click, the focus on ${document.activeElement?.id || document.activeElement?.tagName}`,
    ).toBe(true)
  })

  it("is seen, and so is a popover opened from it, while the focus is in that one", async () => {
    const outer = popover({ id: "outer-panel" })
    const inner = popover({ id: "inner-panel" })
    mount(`
      <div id="box" style="block-size: 150px; overflow: auto; margin-block-start: 2rem; border: 1px solid">
        <div style="block-size: 60px"></div>
        <lt-popover ${attr(outer.host)}>
          <button ${attr(outer.trigger)} class="lt-button" id="outer-trigger">More</button>
          <div ${attr(outer.panel)}>
            <lt-popover ${attr(inner.host)}>
              <button ${attr(inner.trigger)} class="lt-button" id="inner-trigger">Move to</button>
              <div ${attr(inner.panel)}><button class="lt-button" type="button" id="deep">Archive</button></div>
            </lt-popover>
          </div>
        </lt-popover>
        <div style="block-size: 400px"></div>
      </div>`)
    await settled()
    const byId = (id: string) => document.getElementById(id) as HTMLElement
    await userEvent.click(byId("outer-trigger"))
    await settled()
    await userEvent.click(byId("inner-trigger"))
    await settled()
    byId("deep").focus()
    await settled()

    const box = byId("box")
    const top = box.getBoundingClientRect().top + box.clientTop
    box.scrollTop +=
      byId("outer-trigger").getBoundingClientRect().bottom - top + 10
    await settled()

    expect(document.activeElement, "the focus left the inner panel").toBe(
      byId("deep"),
    )
    expect(seen(byId("inner-panel")), "the inner panel is not seen").toBe(true)
    expect(seen(byId("outer-panel")), "the outer panel is not seen").toBe(true)
  })

  it("is not seen when it is moved, open, into a box where the button is out of view, after the focus was in it", async () => {
    await openInBox()
    parts().action.focus()
    await settled()
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div id="second-box" style="block-size: 150px; overflow: auto">
        <div style="block-size: 300px"></div><div id="destination"></div>
        <div style="block-size: 300px"></div></div>`,
    )
    const second = document.getElementById("second-box") as HTMLElement
    second.scrollTop = 0
    await settled()

    // A keyed reorder in React, or a morph that moves a row, does this.
    ;(document.getElementById("destination") as HTMLElement).append(
      parts().host,
    )
    await settled()

    expect(parts().host.open, "the popover closed").toBe(true)
    expect(
      seen(parts().panel),
      `the panel is seen, with the focus on ${document.activeElement?.tagName}`,
    ).toBe(false)
  })

  it("is not seen when the server takes the panel away and sends it back, after the focus was in it", async () => {
    await openInBox("server")
    parts().action.focus()
    await settled()
    await scrollBoxTo(-10)
    const markup = parts().panel.outerHTML

    parts().panel.remove()
    await settled()
    parts().trigger.insertAdjacentHTML("afterend", markup)
    await settled()

    expect(
      seen(parts().panel),
      `the panel is seen, with the focus on ${document.activeElement?.tagName}`,
    ).toBe(false)
  })

  it.runIf("moveBefore" in Element.prototype)(
    "is seen when a new panel in a shadow root gets the action that has the focus",
    async () => {
      mount(`<div id="shadow-host"></div>`)
      const shadowHost = document.getElementById("shadow-host") as HTMLElement
      const root = shadowHost.attachShadow({ mode: "open" })
      for (const sheet of document.querySelectorAll("style"))
        root.append(sheet.cloneNode(true))
      const wrapper = document.createElement("div")
      wrapper.innerHTML = inBox("open server-controlled")
      root.append(wrapper)
      await settled()
      const inRoot = (id: string) => root.getElementById(id) as HTMLElement
      inRoot("action").focus()
      await settled()
      const box = inRoot("box")
      const top = box.getBoundingClientRect().top + box.clientTop
      box.scrollTop +=
        inRoot("trigger").getBoundingClientRect().bottom - top + 10
      await settled()

      // A new panel, and the action moved into it as it is, so it keeps
      // the focus.
      const old = inRoot("panel")
      const fresh = old.cloneNode(false) as HTMLElement
      fresh.removeAttribute("id")
      fresh.removeAttribute("style")
      const moveBefore = (
        Element.prototype as unknown as {
          moveBefore(this: Element, node: Node, child: Node | null): void
        }
      ).moveBefore
      old.after(fresh)
      moveBefore.call(fresh, inRoot("action"), null)
      old.remove()
      fresh.id = "panel"
      await settled()

      expect(root.activeElement, "the action lost the focus").toBe(
        inRoot("action"),
      )
      // Asked of the root: the document sees only the shadow host.
      const area = fresh.getBoundingClientRect()
      const at = root.elementFromPoint(
        (area.left + area.right) / 2,
        (area.top + area.bottom) / 2,
      )
      expect(
        at !== null && fresh.contains(at),
        "the new panel is not seen",
      ).toBe(true)
    },
  )

  it("is seen when the button has no box of its own", async () => {
    mount(
      inBox("open server-controlled").replace(
        'id="trigger"',
        'id="trigger" style="display: contents"',
      ),
    )
    await settled()

    expect(seen(parts().panel), "the panel is not seen").toBe(true)
  })

  it("stays unseen when an update takes the panel's style while the button is out of its box", async () => {
    await openInBox("server")
    await scrollBoxTo(-10)
    const { panel } = parts()
    const focused = document.activeElement as HTMLElement
    const clone = panel.cloneNode(true) as HTMLElement
    clone.removeAttribute("style")

    morph(panel, clone.outerHTML)
    await settled()

    expect(seen(parts().panel), `the panel is seen, ${where()}`).toBe(false)
    expect(stillOpen(focused).join("; ")).toBe("")
  })

  it("is not seen while the page is scrolled past the button, and is seen again when it comes back", async () => {
    await openInBox()
    const focused = document.activeElement as HTMLElement
    const button = parts().trigger.getBoundingClientRect()
    window.scrollTo(0, window.scrollY + button.bottom + 10)
    await settled()

    expect(seen(parts().panel), `the panel is seen, ${where()}`).toBe(false)
    expect(stillOpen(focused).join("; ")).toBe("")

    window.scrollTo(0, 0)
    await settled()
    expect(seen(parts().panel), `the panel is not seen, ${where()}`).toBe(true)
  })

  it("is seen while part of the button is still in the window", async () => {
    await openInBox()
    const button = parts().trigger.getBoundingClientRect()
    // The button's bottom 10 pixels in the window, the rest above it.
    window.scrollTo(0, window.scrollY + button.bottom - 10)
    await settled()

    expect(seen(parts().panel), `the panel is not seen, ${where()}`).toBe(true)
  })

  it("is seen at once when it is opened again after a close while the button was out of view", async () => {
    await openInBox()
    await scrollBoxTo(-10)
    parts().host.hide()
    ;(document.getElementById("box") as HTMLElement).scrollTop = 0
    await settled()

    await userEvent.click(parts().trigger)
    await settled()
    expect(seen(parts().panel), `the panel is not seen, ${where()}`).toBe(true)
  })
})
