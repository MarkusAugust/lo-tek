/// <reference path="../../../types/css.d.ts" />

import { createElement as h } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { server, userEvent } from "vitest/browser"

import { lt as ltReact } from "../../../react"
import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { frameDocument, keepsComponents } from "../../../testing/frame"
import { attr } from "../../../testing/markup"
import { datastarPatch, morph } from "../../../testing/update"
import { defineLtPopover, type LtPopover } from "./lt-popover"
import { popover, popoverPlacements } from "./popover"

import "../../../tokens/tokens.css"
import "./popover.css"
import "../../css/button/button.css"
import "../../css/list/list.css"

/** The markup the server sends, built with the builder function and not by hand. */
const BOX = popover({ id: "panel" })

async function paint() {
  await customElements.whenDefined("lt-popover")
  await waitForPaint()
}

describe("lt-popover", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  beforeEach(async () => {
    mount(`
      <lt-popover placement="bottom-end" ${attr(BOX.host)}>
        <button ${attr(BOX.trigger)} class="lt-button" id="trigger">Actions</button>
        <ul ${attr(BOX.panel)} data-variant="plain">
          <li><button class="lt-button" data-variant="ghost" type="button">Archive</button></li>
          <li><button class="lt-button" data-variant="ghost" type="button">Delete</button></li>
        </ul>
      </lt-popover>
    `)
    await paint()
  })

  it("gets the wiring from the server, not from the component", () => {
    const trigger = document.getElementById("trigger") as HTMLElement
    const panel = document.getElementById("panel") as HTMLElement

    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    expect(trigger.getAttribute("aria-controls")).toBe("panel")
    expect(trigger.getAttribute("popovertarget")).toBe("panel")
    expect(panel.getAttribute("popover")).toBe("auto")
    expect(panel.classList.contains("lt-popover")).toBe(true)
  })

  it("does not ask the template to preserve anything", () => {
    // The state is the user's, and the component sets it back itself after
    // a patch. If `data-preserve-attr` comes back here, someone has revived
    // the contract the template had to copy from the documentation.
    const host = document.querySelector("lt-popover") as HTMLElement
    const button = document.querySelector("button") as HTMLElement
    const panel = document.getElementById("panel") as HTMLElement

    expect(host.hasAttribute("data-preserve-attr")).toBe(false)
    expect(button.hasAttribute("data-preserve-attr")).toBe(false)
    expect(panel.hasAttribute("data-preserve-attr")).toBe(false)
  })

  it("opens and closes on click", async () => {
    const trigger = document.getElementById("trigger") as HTMLElement
    const panel = document.getElementById("panel") as HTMLElement

    trigger.click()
    await paint()
    expect(panel.matches(":popover-open")).toBe(true)
    expect(trigger.getAttribute("aria-expanded")).toBe("true")

    trigger.click()
    await paint()
    expect(panel.matches(":popover-open")).toBe(false)
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
  })

  it("closes on Escape and gives focus back to the button", async () => {
    const trigger = document.getElementById("trigger") as HTMLElement

    trigger.click()
    await paint()

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    await paint()

    const panel = document.getElementById("panel") as HTMLElement
    expect(panel.matches(":popover-open")).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it("closes on a click outside", async () => {
    const trigger = document.getElementById("trigger") as HTMLElement
    trigger.click()
    await paint()

    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await paint()

    const panel = document.getElementById("panel") as HTMLElement
    expect(panel.matches(":popover-open")).toBe(false)
  })

  it("reports when the panel opens and closes", async () => {
    const box = document.querySelector("lt-popover") as HTMLElement
    const messages: boolean[] = []
    box.addEventListener("popover-toggle", (event) => {
      messages.push(event.detail.open)
    })

    const trigger = document.getElementById("trigger") as HTMLElement
    trigger.click()
    await paint()
    trigger.click()
    await paint()

    expect(messages).toEqual([true, false])
  })

  it("has no accessibility violations when the panel is open", async () => {
    const trigger = document.getElementById("trigger") as HTMLElement
    trigger.click()
    await paint()

    await expectNoAccessibilityViolations()
  })
})

/**
 * How the component recognises its parts.
 *
 * The button used to be marked with `slot="trigger"`, a leftover from when
 * the component had shadow DOM. Without a shadow root `slot` does nothing in
 * HTML, so the attribute looked like something it was not. Now the component
 * reads the wiring that has to be there anyway: the panel has `popover`, and
 * the button points to it with `aria-controls`.
 */
describe("lt-popover finds its parts", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  it("does not emit slot at all", () => {
    expect(Object.keys(popover({ id: "x" }).trigger)).not.toContain("slot")
  })

  it("works on markup with no slot at all", async () => {
    mount(`
      <lt-popover ${attr(BOX.host)}>
        <button ${attr(BOX.trigger)} class="lt-button" id="aria-only">Actions</button>
        <ul ${attr(BOX.panel)}><li>Archive</li></ul>
      </lt-popover>
    `)
    await paint()

    const button = document.getElementById("aria-only") as HTMLButtonElement
    const panel = document.querySelector("[popover]") as HTMLElement

    expect(document.querySelectorAll("[slot]")).toHaveLength(0)

    button.click()
    await waitForPaint()

    expect(panel.matches(":popover-open")).toBe(true)
    expect(button.getAttribute("aria-expanded")).toBe("true")
  })

  it("leaves an old slot attribute alone without harm", async () => {
    // A server that has not been updated yet still sends `slot="trigger"`.
    // That must not get in the way: the attribute is inert without a shadow root.
    mount(`
      <lt-popover ${attr(BOX.host)}>
        <button ${attr(BOX.trigger)} slot="trigger" class="lt-button" id="with-slot">Actions</button>
        <ul ${attr(BOX.panel)}><li>Archive</li></ul>
      </lt-popover>
    `)
    await paint()

    const button = document.getElementById("with-slot") as HTMLButtonElement
    const panel = document.querySelector("[popover]") as HTMLElement

    button.click()
    await waitForPaint()

    expect(panel.matches(":popover-open")).toBe(true)
  })
})

describe("lt-popover positions the panel", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  function markup(id: string, host = "", panel = 'popover="manual"') {
    return `
      <lt-popover ${host}>
        <button aria-controls="${id}" aria-expanded="false" class="lt-button" id="${id}-button">Breaker actions</button>
        <ul class="lt-popover" id="${id}" ${panel}><li>Mark returned</li><li>Retire the breaker</li></ul>
      </lt-popover>
    `
  }

  async function openPanel(id: string) {
    ;(document.getElementById(`${id}-button`) as HTMLElement).click()
    await paint()
    return {
      button: (
        document.getElementById(`${id}-button`) as HTMLElement
      ).getBoundingClientRect(),
      panel: (
        document.getElementById(id) as HTMLElement
      ).getBoundingClientRect(),
    }
  }

  it("hangs below the button, with the same left edge", async () => {
    mount(markup("p1"))
    await paint()
    const { button, panel } = await openPanel("p1")

    expect(Math.abs(panel.left - button.left)).toBeLessThan(1.5)
    expect(Math.abs(panel.top - (button.bottom + 4))).toBeLessThan(1.5)
  })

  it("aligns the right edges with bottom-end", async () => {
    mount(markup("p2", 'placement="bottom-end"'))
    await paint()
    const { button, panel } = await openPanel("p2")

    expect(Math.abs(panel.right - button.right)).toBeLessThan(1.5)
  })

  it("makes start the right edge in right-to-left", async () => {
    // The position is physical, but `start` and `end` follow the reading
    // direction. With logical `inset-inline-start` and a physical value the
    // panel ended up on the opposite side of the button.
    mount(`<div dir="rtl">${markup("p3")}</div>`)
    await paint()
    const { button, panel } = await openPanel("p3")

    expect(Math.abs(panel.right - button.right)).toBeLessThan(1.5)
    expect(Math.abs(panel.top - (button.bottom + 4))).toBeLessThan(1.5)
  })

  it("drops below the button when there is no room above", async () => {
    // `top-start` did not clamp, and a panel at the top of the page was
    // entirely off screen, with no way to scroll to it.
    mount(markup("p4", 'placement="top-start"'))
    await paint()
    const { button, panel } = await openPanel("p4")

    expect(panel.top).toBeGreaterThanOrEqual(4)
    expect(Math.abs(panel.top - (button.bottom + 4))).toBeLessThan(1.5)
  })

  it("keeps up when the browser itself closes an auto popover", async () => {
    // Hand-written markup with a bare `popover` is `auto`, and then the
    // browser closes the panel itself. The host was left with `open`, and the
    // next click on the button did nothing visible.
    mount(markup("p5", "", "popover"))
    await paint()
    const host = document.querySelector("lt-popover") as HTMLElement
    const button = document.getElementById("p5-button") as HTMLElement
    const panel = document.getElementById("p5") as HTMLElement
    const messages: boolean[] = []
    host.addEventListener("popover-toggle", (e) => messages.push(e.detail.open))

    button.click()
    await paint()
    expect(host.hasAttribute("open")).toBe(true)

    // The way the browser does it on light dismiss.
    panel.hidePopover()
    await paint()

    expect(host.hasAttribute("open")).toBe(false)
    expect(button.getAttribute("aria-expanded")).toBe("false")
    expect(messages).toEqual([true, false])

    button.click()
    await paint()
    expect(panel.matches(":popover-open")).toBe(true)
  })

  it("sets the position again after a patch strips style", async () => {
    mount(markup("p6"))
    await paint()
    await openPanel("p6")
    const panel = document.getElementById("p6") as HTMLElement
    // The attribute is read directly: WebKit returns an empty string from
    // `style.getPropertyValue` for a custom property.
    const position = () => panel.getAttribute("style") ?? ""
    expect(position()).toContain("--lt-popover-top")

    panel.removeAttribute("style")
    await paint()

    expect(position()).toContain("--lt-popover-top")
  })

  it("lets the builder function set placement on the host", () => {
    expect(popover({ id: "x" }).host.placement).toBeUndefined()
    expect(popover({ id: "x", placement: "top-end" }).host.placement).toBe(
      "top-end",
    )
    expect(popoverPlacements).toEqual([
      "bottom-start",
      "bottom-end",
      "top-start",
      "top-end",
    ])
    expect(popover.isPlacement("top-end")).toBe(true)
    expect(popover.isPlacement("middle")).toBe(false)
  })
})

/*
 * Markup written without JavaScript: a button and a panel with the class,
 * without `popover`, id or `aria-controls`. The component fills in `popover`,
 * but never an id: a panel with an id the server did not send is replaced on
 * the next update. `WITH_ID` is what the recipe shows, with the id from the
 * template.
 */
const BARE = `
  <lt-popover>
    <button class="lt-button" id="bare-button">Actions</button>
    <ul class="lt-popover" data-variant="plain">
      <li><button class="lt-button" data-variant="ghost" type="button">Archive</button></li>
    </ul>
  </lt-popover>`

const WITH_ID = BARE.replace(
  '<ul class="lt-popover"',
  '<ul class="lt-popover" id="menu"',
)

describe("lt-popover wires up bare structure", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  function parts() {
    return {
      button: document.getElementById("bare-button") as HTMLButtonElement,
      panel: document.querySelector("ul.lt-popover") as HTMLElement,
    }
  }

  it("never writes an id on the panel, and still opens on click", async () => {
    mount(BARE)
    await paint()
    const { button, panel } = parts()

    expect(panel.getAttribute("popover")).toBe("manual")
    expect(panel.hasAttribute("id")).toBe(false)
    expect(button.hasAttribute("aria-controls")).toBe(false)
    expect(button.getAttribute("aria-expanded")).toBe("false")

    button.click()
    await waitForPaint()
    expect(panel.matches(":popover-open")).toBe(true)
    expect(button.getAttribute("aria-expanded")).toBe("true")
    ;(document.querySelector("lt-popover") as LtPopover).hide()
  })

  it("writes aria-controls from the id the template gave the panel, and opens on click", async () => {
    mount(WITH_ID)
    await paint()
    const { button, panel } = parts()

    expect(panel.getAttribute("popover")).toBe("manual")
    expect(panel.id).toBe("menu")
    expect(button.getAttribute("aria-controls")).toBe("menu")
    expect(button.getAttribute("aria-expanded")).toBe("false")

    button.click()
    await waitForPaint()
    expect(panel.matches(":popover-open")).toBe(true)
    expect(button.getAttribute("aria-expanded")).toBe("true")

    await expectNoAccessibilityViolations()
    ;(document.querySelector("lt-popover") as LtPopover).hide()
  })

  it("keeps the popover open when a patch removes both open and popover", async () => {
    /*
     * A morph from a template without `popover` removes `open` on the host
     * and `popover` on the panel in the same pass. The component closes,
     * reopens in the next microtask, and only after that does `toggle` arrive
     * with "closed" from the closing, as a separate task. It was taken as the
     * user closing it, and the popover stayed closed after a patch that said
     * nothing about it.
     */
    mount(BARE)
    await paint()
    const { button, panel } = parts()
    const host = document.querySelector("lt-popover") as LtPopover
    button.click()
    await waitForPaint()
    expect(panel.matches(":popover-open")).toBe(true)

    host.removeAttribute("open")
    panel.removeAttribute("popover")
    await waitForPaint()
    await waitForPaint()

    expect(host.open).toBe(true)
    expect(panel.getAttribute("popover")).toBe("manual")
    expect(panel.matches(":popover-open")).toBe(true)
    expect(button.getAttribute("aria-expanded")).toBe("true")
    host.hide()
  })

  it("does not open by itself when server-controlled is set and removed again", async () => {
    mount(BARE)
    await paint()
    const { button, panel } = parts()
    const host = document.querySelector("lt-popover") as LtPopover
    button.click()
    await waitForPaint()
    expect(panel.matches(":popover-open")).toBe(true)

    // The server takes over and closes it. Then it lets go again. If the
    // component remembered that the user opened the popover, it popped open
    // the moment the attribute was removed.
    host.setAttribute("server-controlled", "")
    host.removeAttribute("open")
    await waitForPaint()
    host.removeAttribute("server-controlled")
    await waitForPaint()
    await waitForPaint()

    expect(host.open).toBe(false)
    expect(panel.matches(":popover-open")).toBe(false)
  })

  it("leaves what the server wrote", async () => {
    // `popover` without a value is `auto`, which is a different value from
    // the component's `manual`. The id also comes from the server.
    mount(
      BARE.replace(
        '<ul class="lt-popover" data-variant="plain">',
        '<ul class="lt-popover" id="own-panel" popover data-variant="plain">',
      ),
    )
    await paint()
    const { button, panel } = parts()

    expect(panel.getAttribute("popover")).toBe("")
    expect(panel.id).toBe("own-panel")
    expect(button.getAttribute("aria-controls")).toBe("own-panel")
  })

  it("does not pick a button that points to something else", async () => {
    mount(
      WITH_ID.replace(
        '<button class="lt-button" id="bare-button">',
        '<button class="lt-button" aria-controls="something-else" id="wrong-button">Filter</button>' +
          '<button class="lt-button" id="bare-button">',
      ),
    )
    await paint()
    const { button, panel } = parts()
    const wrong = document.getElementById("wrong-button") as HTMLElement

    expect(button.getAttribute("aria-controls")).toBe(panel.id)
    expect(wrong.getAttribute("aria-controls")).toBe("something-else")
    expect(wrong.hasAttribute("aria-expanded")).toBe(false)
  })

  it("sets the wiring back after a patch", async () => {
    mount(WITH_ID)
    await paint()
    const { button, panel } = parts()

    // The way a morph does it: everything that was not in the server's HTML
    // is removed. The id was there, so it stays.
    panel.removeAttribute("popover")
    for (const name of ["aria-controls", "aria-expanded"]) {
      button.removeAttribute(name)
    }
    await waitForPaint()

    expect(panel.id).toBe("menu")
    expect(panel.getAttribute("popover")).toBe("manual")
    expect(button.getAttribute("aria-controls")).toBe("menu")
    expect(button.getAttribute("aria-expanded")).toBe("false")
  })

  it("uses the panel's id when a patch from the server gives it one", async () => {
    mount(BARE)
    await paint()
    const { button, panel } = parts()
    expect(button.hasAttribute("aria-controls")).toBe(false)

    panel.id = "menu"
    await waitForPaint()

    expect(button.getAttribute("aria-controls")).toBe("menu")
  })

  it("makes the button a plain button, so it does not submit the form", async () => {
    mount(`
      <form id="form">
        <lt-popover>
          <button class="lt-button">What does this mean?</button>
          <div class="lt-popover">Explanation</div>
        </lt-popover>
      </form>`)
    await paint()
    let submitted = 0
    document.getElementById("form")?.addEventListener("submit", (event) => {
      submitted++
      event.preventDefault()
    })
    const button = document.querySelector("button") as HTMLButtonElement

    button.click()
    await paint()
    expect(submitted).toBe(0)
    expect(document.querySelector("lt-popover")?.hasAttribute("open")).toBe(
      true,
    )

    // A patch from the template strips `type` again.
    button.removeAttribute("type")
    await paint()
    expect(button.getAttribute("type")).toBe("button")
  })

  it("corrects an empty type, but leaves a button that says submit", async () => {
    mount(`
      <lt-popover id="empty">
        <button class="lt-button" type="">What does this mean?</button>
        <div class="lt-popover">Explanation</div>
      </lt-popover>
      <lt-popover id="send">
        <button class="lt-button" type="submit">Send</button>
        <div class="lt-popover">Explanation</div>
      </lt-popover>`)
    await paint()

    expect(document.querySelector("#empty button")?.getAttribute("type")).toBe(
      "button",
    )
    expect(document.querySelector("#send button")?.getAttribute("type")).toBe(
      "submit",
    )
  })

  it("writes nothing on markup from lt.popover()", async () => {
    // The direct claim behind "what the server wrote stays": zero mutation
    // records from the component's first pass.
    const wrapper = document.createElement("div")
    wrapper.innerHTML = `
      <lt-popover ${attr(BOX.host)}>
        <button ${attr(BOX.trigger)} class="lt-button">Actions</button>
        <ul ${attr(BOX.panel)}><li>Archive</li></ul>
      </lt-popover>`
    const host = wrapper.querySelector("lt-popover") as HTMLElement
    const records: MutationRecord[] = []
    const observer = new MutationObserver((r) => records.push(...r))
    observer.observe(host, {
      attributes: true,
      childList: true,
      subtree: true,
    })

    document.body.append(wrapper)
    await paint()

    expect(records.map((p) => `${p.type} ${p.attributeName}`)).toEqual([])
    observer.disconnect()
    wrapper.remove()
  })
})

describe("lt-popover when React writes the property", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  it("does not open the popover when the property is set to undefined", async () => {
    mount(
      `<lt-popover ${attr(BOX.host)}>
        <button type="button" ${attr(BOX.trigger)}>Actions</button>
        <div ${attr(BOX.panel)}>Content</div>
      </lt-popover>`,
    )
    await customElements.whenDefined("lt-popover")
    await waitForPaint()
    const host = document.querySelector("lt-popover") as LtPopover

    // The way React 19 writes a prop that is gone.
    ;(host as unknown as { open: undefined }).open = undefined
    await waitForPaint()

    expect(host.hasAttribute("open")).toBe(false)
    expect(document.getElementById("panel")?.matches(":popover-open")).toBe(
      false,
    )
  })

  it("sends no popover-toggle when open is set as a property or attribute", async () => {
    /*
     * The event comes from the user and the methods. If it also came from the
     * property and the attribute, the Datastar recipe with `data-attr:open`
     * and `data-on:popover-toggle` would get its own signal back.
     */
    mount(
      `<lt-popover ${attr(BOX.host)}>
        <button type="button" ${attr(BOX.trigger)}>Actions</button>
        <div ${attr(BOX.panel)}>Content</div>
      </lt-popover>`,
    )
    await customElements.whenDefined("lt-popover")
    await waitForPaint()
    const host = document.querySelector("lt-popover") as LtPopover
    const panel = document.getElementById("panel") as HTMLElement
    const log: boolean[] = []
    host.addEventListener("popover-toggle", (e) => log.push(e.detail.open))

    host.open = true
    await waitForPaint()
    expect(panel.matches(":popover-open")).toBe(true)
    host.open = false
    await waitForPaint()
    host.setAttribute("open", "")
    await waitForPaint()
    host.removeAttribute("open")
    await waitForPaint()
    expect(panel.matches(":popover-open")).toBe(false)
    expect(log).toEqual([])

    host.show()
    host.hide()
    expect(log).toEqual([true, false])
  })
})

describe("lt-popover inside a modal dialog", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  it("closes only the popover on Escape, not the dialog", async () => {
    mount(`
      <dialog id="dialog">
        <lt-popover ${attr(BOX.host)}>
          <button type="button" ${attr(BOX.trigger)}>Actions</button>
          <div ${attr(BOX.panel)}><button type="button">Archive</button></div>
        </lt-popover>
      </dialog>`)
    await customElements.whenDefined("lt-popover")
    const dialog = document.getElementById("dialog") as HTMLDialogElement
    const host = document.querySelector("lt-popover") as LtPopover
    dialog.showModal()
    host.show()
    await waitForPaint()
    expect(host.open).toBe(true)

    // A real key press: a synthetic event never closes a dialog, so only
    // this shows that the dialog actually survives.
    ;(document.querySelector("#panel button") as HTMLElement).focus()
    await userEvent.keyboard("{Escape}")
    await waitForPaint()

    expect(host.open, "the popover was not closed").toBe(false)
    expect(dialog.open, "Escape closed the dialog too").toBe(true)
    dialog.close()
  })

  it("closes on Escape in another field, but leaves focus there", async () => {
    // Before, focus jumped from the field the user was in to the button.
    mount(`
      <lt-popover ${attr(BOX.host)}>
        <button type="button" ${attr(BOX.trigger)}>Actions</button>
        <div ${attr(BOX.panel)}>Content</div>
      </lt-popover>
      <input id="other">`)
    await customElements.whenDefined("lt-popover")
    const host = document.querySelector("lt-popover") as LtPopover
    host.show()
    await waitForPaint()

    const other = document.getElementById("other") as HTMLInputElement
    other.focus()
    await userEvent.keyboard("{Escape}")
    await waitForPaint()

    expect(host.open).toBe(false)
    expect(document.activeElement).toBe(other)
  })

  it("lets a modal dialog opened on top of the popover be closed by its own key press", async () => {
    // A panel from a template, which is `manual`: an `auto` one is closed by
    // the browser when the dialog opens.
    mount(`
      <lt-popover>
        <button type="button">Actions</button>
        <div class="lt-popover" id="panel">Content</div>
      </lt-popover>
      <dialog id="on-top"><button type="button" id="ok">Ok</button></dialog>`)
    await customElements.whenDefined("lt-popover")
    const host = document.querySelector("lt-popover") as LtPopover
    host.show()
    await waitForPaint()

    const onTop = document.getElementById("on-top") as HTMLDialogElement
    onTop.showModal()
    ;(document.getElementById("ok") as HTMLElement).focus()
    await userEvent.keyboard("{Escape}")
    await waitForPaint()

    expect(onTop.open, "the dialog was not closed").toBe(false)
    expect(host.open, "the popover underneath was closed").toBe(true)
  })

  it("closes the popover, not the dialog, when focus is on the dialog itself", async () => {
    // A click on text in the panel gives the dialog focus, not `body`.
    // Before, Escape then closed the dialog and left the popover open in it.
    mount(`
      <dialog id="dialog" tabindex="-1">
        <lt-popover ${attr(BOX.host)}>
          <button type="button" ${attr(BOX.trigger)}>Actions</button>
          <div ${attr(BOX.panel)}>Content</div>
        </lt-popover>
      </dialog>`)
    await customElements.whenDefined("lt-popover")
    const dialog = document.getElementById("dialog") as HTMLDialogElement
    const host = document.querySelector("lt-popover") as LtPopover
    dialog.showModal()
    host.show()
    await waitForPaint()

    dialog.focus()
    await userEvent.keyboard("{Escape}")
    await waitForPaint()

    expect(host.open, "the popover was not closed").toBe(false)
    expect(dialog.open, "Escape closed the dialog").toBe(true)
    dialog.close()
  })

  it("closes the inner of two nested popovers first", async () => {
    const inner = popover({ id: "inner" })
    mount(`
      <lt-popover ${attr(BOX.host)} id="outer">
        <button type="button" ${attr(BOX.trigger)}>Menu</button>
        <div ${attr(BOX.panel)}>
          <lt-popover ${attr(inner.host)} id="nested">
            <button type="button" ${attr(inner.trigger)}>Help</button>
            <div ${attr(inner.panel)}><button type="button" id="inside">Ok</button></div>
          </lt-popover>
        </div>
      </lt-popover>`)
    await customElements.whenDefined("lt-popover")
    const outer = document.getElementById("outer") as LtPopover
    const nested = document.getElementById("nested") as LtPopover
    outer.show()
    nested.show()
    await waitForPaint()

    ;(document.getElementById("inside") as HTMLElement).focus()
    await userEvent.keyboard("{Escape}")
    await waitForPaint()
    // Before, the outer one closed and left the inner one open.
    expect(nested.open).toBe(false)
    expect(outer.open).toBe(true)

    await userEvent.keyboard("{Escape}")
    await waitForPaint()
    expect(outer.open).toBe(false)
  })

  it("closes on Escape from a field in a shadow root in the panel", async () => {
    if (!customElements.get("shadow-field")) {
      customElements.define(
        "shadow-field",
        class extends HTMLElement {
          connectedCallback() {
            this.attachShadow({ mode: "open" }).innerHTML = "<input>"
          }
        },
      )
    }
    mount(`
      <lt-popover ${attr(BOX.host)}>
        <button type="button" ${attr(BOX.trigger)}>Actions</button>
        <div ${attr(BOX.panel)}><shadow-field></shadow-field></div>
      </lt-popover>`)
    await customElements.whenDefined("lt-popover")
    const host = document.querySelector("lt-popover") as LtPopover
    host.show()
    await waitForPaint()

    const field = document
      .querySelector("shadow-field")
      ?.shadowRoot?.querySelector("input") as HTMLInputElement
    field.focus()
    await userEvent.keyboard("{Escape}")
    await waitForPaint()

    expect(host.open).toBe(false)
  })

  it("leaves a key press something else has already handled", async () => {
    // A suggestion list in the popover closes on Escape and calls
    // `preventDefault`. Before, the same key press closed the popover too.
    mount(`
      <lt-popover ${attr(BOX.host)}>
        <button type="button" ${attr(BOX.trigger)}>Actions</button>
        <div ${attr(BOX.panel)}><input id="field"></div>
      </lt-popover>`)
    await customElements.whenDefined("lt-popover")
    const host = document.querySelector("lt-popover") as LtPopover
    host.show()
    await waitForPaint()

    const field = document.getElementById("field") as HTMLInputElement
    field.addEventListener("keydown", (event) => event.preventDefault())
    field.focus()
    await userEvent.keyboard("{Escape}")
    await waitForPaint()

    expect(host.open).toBe(true)
    expect(document.activeElement).toBe(field)
  })

  it("does not touch Escape when the popover is closed", async () => {
    mount(`
      <lt-popover ${attr(BOX.host)}>
        <button type="button" ${attr(BOX.trigger)}>Actions</button>
        <div ${attr(BOX.panel)}>Content</div>
      </lt-popover>
      <button type="button" id="other">Other</button>`)
    await customElements.whenDefined("lt-popover")
    await waitForPaint()
    const other = document.getElementById("other") as HTMLElement
    other.focus()

    const press = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    })
    other.dispatchEvent(press)

    expect(press.defaultPrevented).toBe(false)
    expect(document.activeElement, "focus was moved to the button").toBe(other)
  })
})

describe("lt-popover when the app and the server both open and close it", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  /** The recipe on the component page. */
  const RECIPE = `<lt-popover id="menu" placement="bottom-end">
    <button class="lt-button" type="button">Actions</button>
    <ul class="lt-popover" id="actions">
      <li><button class="lt-button" data-variant="ghost" type="button">Mark LDG-117 returned</button></li>
    </ul>
  </lt-popover>`
  const host = () => document.getElementById("menu") as LtPopover
  const panel = () => document.getElementById("actions") as HTMLElement
  const item = () => panel().querySelector("button") as HTMLElement

  it("remembers show() on a popover the server opened", async () => {
    /*
     * `show()` returned before the setter when the panel was open already,
     * so the app's message was not noted, and the next patch without `open`
     * closed the panel.
     */
    mount(RECIPE.replace("<lt-popover", "<lt-popover open"))
    await paint()
    host().show()

    datastarPatch(RECIPE)
    await paint()

    expect(panel().matches(":popover-open")).toBe(true)
  })

  it("gives focus in the panel back to the button when hide() closes it", async () => {
    // Escape alone did it, and otherwise the focus was lost to the page.
    mount(RECIPE)
    await paint()
    host().show()
    await paint()
    item().focus()

    host().hide()
    await paint()

    expect(document.activeElement).toBe(host().querySelector("button"))
  })

  /*
   * The same in a shadow root, where `document.activeElement` is the shadow
   * host: the component did not see the focus in the panel, and Chromium
   * left it on `<body>`. A focus outside the root stays where it is.
   */
  describe("in a shadow root", () => {
    async function inShadow(open = false, recipe = RECIPE) {
      mount(
        `<div id="shadow-host"></div><input id="outside" aria-label="Outside">`,
      )
      const root = (
        document.getElementById("shadow-host") as HTMLElement
      ).attachShadow({ mode: "open" })
      root.innerHTML = open
        ? recipe.replace("<lt-popover", "<lt-popover open")
        : recipe
      await paint()
      const menu = root.getElementById("menu") as LtPopover
      if (!open) menu.show()
      await paint()
      const action = root
        .getElementById("actions")
        ?.querySelector("button") as HTMLElement
      action.focus()
      return { root, menu, button: menu.querySelector("button") as HTMLElement }
    }

    for (const [how, close] of Object.entries({
      "hide()": (menu: LtPopover) => menu.hide(),
      "toggle()": (menu: LtPopover) => menu.toggle(),
    }))
      it(`gives the focus in the panel back to the button when ${how} closes it`, async () => {
        const { root, menu, button } = await inShadow()
        close(menu)
        await paint()

        expect(root.activeElement).toBe(button)
      })

    for (const way of ["attributes", "idiomorph"] as const)
      it(`gives the focus back to the button when the server takes open, by ${way}`, async () => {
        const { root, menu, button } = await inShadow(true)
        if (way === "attributes") menu.removeAttribute("open")
        else morph(menu, RECIPE)
        await paint()

        expect(root.getElementById("actions")?.matches(":popover-open")).toBe(
          false,
        )
        expect(root.activeElement).toBe(button)
      })

    it("gives the focus back to the button when the patch that takes open also takes the action that had it", async () => {
      const { root, menu, button } = await inShadow(true)
      morph(menu, RECIPE.replace(/<li>[\s\S]*<\/li>/, ""))
      await paint()

      expect(root.activeElement).toBe(button)
    })

    it("gives the focus back to the button when a dialog opened from the panel closes", async () => {
      // The menu demos on the component pages are in shadow roots: an action
      // opens a modal dialog, the browser closes the panel under it, and when
      // the dialog closes the focus went back to the hidden action, and so
      // to `<body>`, in all three engines.
      // `auto`, as the menu recipe writes it: the browser closes the panel
      // when the dialog opens.
      const { root, button } = await inShadow(
        false,
        RECIPE.replace('id="actions"', 'id="actions" popover="auto"'),
      )
      root.append(
        Object.assign(document.createElement("dialog"), {
          innerHTML: `<form method="dialog"><button value="no">Keep it</button></form>`,
        }),
      )
      const dialog = root.querySelector("dialog") as HTMLDialogElement
      const action = root
        .getElementById("actions")
        ?.querySelector("button") as HTMLElement
      action.addEventListener("click", () => dialog.showModal())
      action.click()
      await paint()
      expect(dialog.matches(":modal")).toBe(true)

      await userEvent.keyboard("{Escape}")
      await paint()

      expect(dialog.open).toBe(false)
      expect(root.activeElement).toBe(button)
    })

    it("leaves a focus outside the root where it is", async () => {
      const { menu } = await inShadow()
      const outside = document.getElementById("outside") as HTMLElement
      outside.focus()
      menu.hide()
      await paint()

      expect(document.activeElement).toBe(outside)
    })
  })

  it("keeps the panel open and focus in it when the server sends the same recipe again", async () => {
    /*
     * The morph takes `open` for a moment, and the component puts it back
     * once the patch has landed. Closing the panel while it waited took the
     * focus from the button in it to the trigger on every patch.
     */
    mount(RECIPE)
    await paint()
    host().show()
    await paint()
    item().focus()

    datastarPatch(RECIPE)
    await paint()

    expect(panel().matches(":popover-open")).toBe(true)
    expect(document.activeElement).toBe(item())
  })

  it.skipIf(!("moveBefore" in Element.prototype))(
    "closes when the server takes open and the page moves the menu in the same task",
    async () => {
      /*
       * A close for a removed `open` waits for the end of the update. A
       * move keeps the panel open, and the component, connected again,
       * took the open panel for one the reader had opened: it wrote `open`
       * back and sent `popover-toggle`, which undid the server's close.
       */
      mount(`<ol id="rows"><li id="first">First</li><li id="row">
        ${RECIPE.replace("<lt-popover", "<lt-popover server-controlled open")}
      </li></ol>`)
      await paint()
      expect(panel().matches(":popover-open")).toBe(true)
      const log: boolean[] = []
      host().addEventListener("popover-toggle", (e) => log.push(e.detail.open))
      item().focus()

      host().removeAttribute("open")
      const rows = document.getElementById("rows") as HTMLElement & {
        moveBefore(node: Node, child: Node | null): void
      }
      rows.moveBefore(
        document.getElementById("row") as HTMLElement,
        document.getElementById("first"),
      )
      await paint()

      expect(host().open).toBe(false)
      expect(panel().matches(":popover-open")).toBe(false)
      expect(log).toEqual([])
    },
  )

  it("takes an element a patch makes a button as its trigger", async () => {
    // The trigger is found by `[role='button']` as well as `button`, so the
    // observer must see `role` change, or the element is never wired.
    mount(`
      <lt-popover>
        <span id="trigger" tabindex="0">Actions</span>
        <ul class="lt-popover" popover><li>Archive</li></ul>
      </lt-popover>
    `)
    await paint()
    const trigger = document.getElementById("trigger") as HTMLElement
    trigger.setAttribute("role", "button")
    await paint()

    expect(trigger.getAttribute("aria-expanded")).toBe("false")
  })
})

/*
 * The open panel is placed by the component, with values it writes in
 * `style` on the panel. A server never writes that attribute, so an update
 * with the server's markup takes it off. The panel must be back by its
 * button when the component has settled, and not where the stylesheet puts
 * it with nothing to go by. It is measured by where its box is against the
 * button's, and nothing here reads the attribute before it is taken: one
 * browser tells the component of the removal only when the attribute has
 * been read since it was last written, and a test that looks first would
 * do that reading for the component.
 */
describe("the open panel stays by its button when an update takes its style", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  const built = popover({ id: "by-button" })
  async function opened(placement: string) {
    mount(`
      <div style="padding: 12rem 16rem">
        <lt-popover placement="${placement}" ${attr(built.host)}>
          <button ${attr(built.trigger)} class="lt-button" id="by-button-trigger">Breaker actions</button>
          <ul ${attr(built.panel)}><li>Mark returned</li><li>Retire the breaker</li></ul>
        </lt-popover>
      </div>
    `)
    await paint()
    const trigger = document.getElementById("by-button-trigger") as HTMLElement
    trigger.click()
    await paint()
    await waitForPaint()
    return {
      trigger,
      panel: document.getElementById("by-button") as HTMLElement,
    }
  }

  const box = (element: Element) => {
    const { left, top, width, height } = element.getBoundingClientRect()
    return [left, top, width, height].map((n) => Math.round(n * 10) / 10)
  }

  /**
   * What is wrong with where the panel stands, in what no machine decides:
   * it is on the side of the button it was asked for, it reaches in over
   * the button's width, and it is not in the corner of the window, where
   * the stylesheet puts it with nothing to go by. Not which edge it lines
   * up with: the component moves a panel in from the edge of the window,
   * and how far depends on how wide the fonts of the machine make it. The
   * exact place is held by comparing with where the panel was.
   */
  function astray(panel: HTMLElement, trigger: HTMLElement, placement: string) {
    const [p, t] = [panel, trigger].map((e) => e.getBoundingClientRect())
    const faults: string[] = []
    if (!panel.matches(":popover-open")) return ["the panel is not open"]
    const below = placement.startsWith("bottom")
    if (below ? p.top < t.bottom - 1 : p.bottom > t.top + 1)
      faults.push(
        `the panel, from ${Math.round(p.top)} to ${Math.round(p.bottom)}, does not stand ${below ? "under" : "over"} the button, from ${Math.round(t.top)} to ${Math.round(t.bottom)}`,
      )
    if (p.right <= t.left || p.left >= t.right)
      faults.push(
        `the panel, from ${Math.round(p.left)} to ${Math.round(p.right)}, is not by the button, from ${Math.round(t.left)} to ${Math.round(t.right)}`,
      )
    if (p.left < 1 && p.top < 1)
      faults.push("the panel is in the corner of the window")
    return faults
  }

  /** The ways an update takes `style` off the panel and changes nothing else. */
  const TAKEN = {
    "the attribute is removed": (panel: HTMLElement) =>
      panel.removeAttribute("style"),
    // The panel as it stands, written as a server writes it: without
    // `style`. The morph then has that one attribute to take off.
    "a morph writes the panel without it": (panel: HTMLElement) => {
      const clone = panel.cloneNode(true) as HTMLElement
      clone.removeAttribute("style")
      morph(panel, clone.outerHTML)
    },
  }

  async function settled() {
    await paint()
    await waitForPaint()
    await waitForPaint()
  }

  for (const placement of popoverPlacements)
    for (const [how, take] of Object.entries(TAKEN))
      it(`has the panel by its button after ${how}, placed ${placement}`, async () => {
        const { trigger, panel } = await opened(placement)
        expect(
          astray(panel, trigger, placement).join("; "),
          "before the update",
        ).toBe("")
        const before = box(panel)

        take(panel)
        await settled()

        expect(astray(panel, trigger, placement).join("; ")).toBe("")
        expect(box(panel)).toEqual(before)
      })

  /*
   * Placing writes `style`, and the component must not take its own
   * writing for an update: with nothing changing nothing is written, and
   * after an update has taken the style the writing stops when the panel
   * is back in its place.
   */
  it("writes nothing on the panel while nothing changes", async () => {
    const { panel } = await opened("bottom-start")
    let writes = 0
    const watching = new MutationObserver(() => {})
    const frames = async (count: number) => {
      for (let i = 0; i < count; i++) await waitForPaint()
      writes += watching.takeRecords().length
    }
    try {
      // Without the old value: an observer that asks for it makes the
      // browser read the attribute, which is the component's to do.
      watching.observe(panel, { attributes: true })
      await frames(10)
      expect(writes, "writes with nothing changing").toBe(0)

      panel.removeAttribute("style")
      await frames(10)
      expect(writes, "writes while it settles").toBeLessThanOrEqual(10)
      writes = 0
      await frames(10)
      expect(writes, "writes after it has settled").toBe(0)
    } finally {
      watching.disconnect()
    }
  })
})

describe("a panel with more than the window holds", () => {
  it("ends inside the window and can be read to the end", async () => {
    mount(`
      <lt-popover>
        <button class="lt-button" type="button" aria-controls="notices" aria-expanded="false">Notices</button>
        <ul id="notices" class="lt-popover" popover="manual">
          ${'<li style="block-size: 40px">Relay 4 is down</li>'.repeat(60)}
          <li id="last">The oldest notice</li>
        </ul>
      </lt-popover>
    `)
    ;(document.querySelector("lt-popover") as LtPopover).show()
    await waitForPaint()

    const panel = document.getElementById("notices") as HTMLElement
    const box = panel.getBoundingClientRect()
    expect(box.top).toBeGreaterThanOrEqual(0)
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight)

    panel.scrollTop = panel.scrollHeight
    const last = document.getElementById("last") as HTMLElement
    expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom)
  })
})

/** Tab, as a keyboard user presses it; WebKit on macOS moves to buttons with Alt+Tab. */
async function pressTab(back = false) {
  const alt = server.browser === "webkit" ? ["{Alt>}", "{/Alt}"] : ["", ""]
  const shift = back ? ["{Shift>}", "{/Shift}"] : ["", ""]
  await userEvent.keyboard(`${alt[0]}${shift[0]}{Tab}${shift[1]}${alt[1]}`)
  await waitForPaint()
}

/** Waits past the `toggle` event too, which is a task of its own. */
async function settled() {
  await paint()
  await waitForPaint()
}

/*
 * The two ways the markup comes: from `lt.popover()`, and from a template
 * that wrote only a button, and a panel with the class and an id.
 */
const MARKUPS = {
  "lt.popover()": (id: string, content: string) => {
    const box = popover({ id })
    return `<lt-popover ${attr(box.host)} id="${id}-host">
      <button ${attr(box.trigger)} class="lt-button" id="${id}-button">Actions</button>
      <div ${attr(box.panel)}>${content}</div>
    </lt-popover>`
  },
  "a template": (id: string, content: string) =>
    `<lt-popover id="${id}-host">
      <button class="lt-button" id="${id}-button">Actions</button>
      <div class="lt-popover" id="${id}">${content}</div>
    </lt-popover>`,
}

/*
 * The panel hangs over what comes after the button. Left open when the
 * keyboard has gone on, it covers the very thing the focus is on.
 */
describe.each(
  Object.entries(MARKUPS),
)("lt-popover closes when the focus leaves it, from %s", (_name, markup) => {
  beforeAll(() => {
    defineLtPopover()
  })

  const id = (name: string) => document.getElementById(name) as HTMLElement
  const shown = (name = "menu") => id(name).matches(":popover-open")
  const active = () => document.activeElement?.id

  async function opened(
    content = `<button type="button" id="first">Archive</button>
        <button type="button" id="last">Delete</button>`,
  ) {
    mount(`<button type="button" id="before">Before</button>
        ${markup("menu", content)}
        <button type="button" id="after">After</button>
        <dialog id="confirm"><button type="button" id="ok">OK</button></dialog>`)
    await paint()
    const toggles: boolean[] = []
    id("menu-host").addEventListener("popover-toggle", (event) =>
      toggles.push(event.detail.open),
    )
    id("menu-button").focus()
    await userEvent.keyboard("{Enter}")
    await settled()
    expect(shown()).toBe(true)
    return toggles
  }

  it("on Tab past the last item, and the focus goes on", async () => {
    const toggles = await opened()
    await pressTab()
    await pressTab()
    expect(active()).toBe("last")
    expect(shown()).toBe(true)

    await pressTab()
    await settled()

    expect(shown()).toBe(false)
    expect(active()).toBe("after")
    expect(id("menu-button").getAttribute("aria-expanded")).toBe("false")
    expect(toggles).toEqual([true, false])
  })

  it("not on Shift+Tab back to the button, but past it", async () => {
    await opened()
    await pressTab()
    expect(active()).toBe("first")

    await pressTab(true)
    expect(active()).toBe("menu-button")
    expect(shown()).toBe(true)

    await pressTab(true)
    await settled()
    expect(active()).toBe("before")
    expect(shown()).toBe(false)
  })

  it("not when the focus goes nowhere, as when the window loses it", async () => {
    await opened()
    id("first").focus()
    id("first").blur()
    await settled()
    expect(shown()).toBe(true)

    // The browser gives the focus back when the reader is back.
    id("first").focus()
    await settled()
    expect(shown()).toBe(true)
  })

  it("also when a press on its text had taken the focus from the items", async () => {
    await opened(
      `<p id="text">Choose what to do.</p><button type="button" id="first">Archive</button>`,
    )
    id("first").focus()
    await userEvent.click(id("text"))
    await settled()
    expect(shown()).toBe(true)

    await pressTab()
    expect(active()).toBe("first")
    await pressTab()
    await settled()
    expect(shown()).toBe(false)
    expect(active()).toBe("after")
  })

  it("also when it has nothing to focus, and was opened with the pointer", async () => {
    // Safari gives a button no focus when it is pressed, so here the focus
    // was never in the popover.
    await opened("EB 100 a night past the return date.")
    ;(document.activeElement as HTMLElement).blur()
    await userEvent.click(id("menu-button"))
    await settled()
    await userEvent.click(id("menu-button"))
    await settled()
    expect(shown()).toBe(true)

    await pressTab()
    await settled()
    expect(active()).toBe("after")
    expect(shown()).toBe(false)
  })

  it("not when an update replaces the item with the focus", async () => {
    await opened()
    id("first").focus()
    id("menu").innerHTML =
      `<button type="button" id="new">Rent it out again</button>`
    await settled()
    expect(shown()).toBe(true)

    id("new").focus()
    await settled()
    expect(shown()).toBe(true)
  })

  it("not when the focus goes into a popover inside it, and both when it leaves both", async () => {
    await opened(
      `${markup("inner", `<button type="button" id="inside">Help</button>`)}
        <button type="button" id="last">Delete</button>`,
    )
    id("inner-button").focus()
    await userEvent.keyboard("{Enter}")
    await settled()
    await pressTab()
    expect(active()).toBe("inside")
    expect([shown(), shown("inner")]).toEqual([true, true])

    // Out of the inner one, and still in the outer.
    await pressTab()
    await settled()
    expect(active()).toBe("last")
    expect([shown(), shown("inner")]).toEqual([true, false])

    id("inner-button").focus()
    await userEvent.keyboard("{Enter}")
    await settled()
    id("inside").focus()
    id("after").focus()
    await settled()
    expect([shown(), shown("inner")]).toEqual([false, false])
    expect(active()).toBe("after")
  })

  it("leaves the focus somewhere to be found after a dialog opened from an item", async () => {
    await opened()
    id("first").focus()
    ;(id("confirm") as HTMLDialogElement).showModal()
    await settled()
    expect(active()).toBe("ok")
    // The button says what the panel is, also where the browser closed it.
    expect(id("menu-button").getAttribute("aria-expanded")).toBe(
      String(shown()),
    )

    ;(id("confirm") as HTMLDialogElement).close()
    await settled()
    // The item when the panel is there still, and otherwise the button.
    expect(active()).toBe(shown() ? "first" : "menu-button")
  })

  it("leaves the focus on the button after a dialog, when the app closed the menu first", async () => {
    await opened()
    id("first").focus()
    ;(id("confirm") as HTMLDialogElement).showModal()
    ;(id("menu-host") as LtPopover).hide()
    await settled()
    expect(active()).toBe("ok")

    ;(id("confirm") as HTMLDialogElement).close()
    await settled()
    expect(active()).toBe("menu-button")
  })

  it("not when a press on its text gives the focus to what it stands in", async () => {
    mount(
      `<main tabindex="-1" id="main">${markup("menu", `<p id="text">Choose what to do.</p><button type="button" id="first">Archive</button>`)}</main>`,
    )
    await paint()
    id("menu-button").focus()
    await userEvent.keyboard("{Enter}")
    await settled()
    await userEvent.click(id("text"))
    await settled()
    expect(active()).toBe("main")
    expect(shown()).toBe(true)
  })

  it("in a shadow root, where the page does not hear the focus move", async () => {
    mount(`<div id="shadow"></div>`)
    const root = id("shadow").attachShadow({ mode: "open" })
    root.innerHTML = `${markup("menu", `<button type="button" id="first">Archive</button>`)}
        <button type="button" id="after">After</button>`
    await paint()
    const get = (name: string) => root.getElementById(name) as HTMLElement
    get("menu-button").click()
    await settled()
    get("first").focus()
    expect(get("menu").matches(":popover-open")).toBe(true)

    get("after").focus()
    await settled()
    expect(get("menu").matches(":popover-open")).toBe(false)
    expect(root.activeElement?.id).toBe("after")
  })
})

/*
 * `popovertarget` on the button opens the panel without the component. The
 * component and the browser must not both answer the same press: together
 * they opened and closed it at once, and the button did nothing.
 */
describe("lt-popover with a button that opens the panel without it", () => {
  const id = (name: string) => document.getElementById(name) as HTMLElement
  const shown = () => id("menu").matches(":popover-open")
  const toggles: boolean[] = []

  function put(tag = "lt-popover", button = "", panel = "popover") {
    toggles.length = 0
    mount(`<${tag} id="host">
        <button class="lt-button" type="button" id="button" popovertarget="menu" ${button}>Actions</button>
        <div class="lt-popover" id="menu" ${panel}>
          <button type="button" id="item">Archive</button>
          <button type="button" id="close" popovertarget="menu" popovertargetaction="hide">Close</button>
        </div>
      </${tag}>
      <p id="outside">Breakers for rent</p>`)
    id("host").addEventListener("popover-toggle", (event) =>
      toggles.push(event.detail.open),
    )
  }

  beforeAll(() => {
    defineLtPopover()
  })

  const PRESSES = {
    "a click": () => userEvent.click(id("button")),
    Enter: async () => {
      id("button").focus()
      await userEvent.keyboard("{Enter}")
    },
    Space: async () => {
      id("button").focus()
      await userEvent.keyboard(" ")
    },
    "click()": async () => id("button").click(),
  }

  for (const value of ["popover", 'popover="auto"', 'popover="manual"'])
    for (const [how, press] of Object.entries(PRESSES))
      it(`opens and closes on ${how}, with ${value}`, async () => {
        put("lt-popover", "", value)
        await settled()

        for (const open of [true, false, true, false]) {
          await press()
          await settled()
          expect(shown()).toBe(open)
          expect(id("host").hasAttribute("open")).toBe(open)
          expect(id("button").getAttribute("aria-expanded")).toBe(String(open))
        }
        expect(toggles).toEqual([true, false, true, false])
      })

  it("does what popovertargetaction says", async () => {
    put("lt-popover", 'popovertargetaction="show"')
    await settled()
    await userEvent.click(id("button"))
    await settled()
    await userEvent.click(id("button"))
    await settled()
    expect(shown()).toBe(true)

    id("button").setAttribute("popovertargetaction", "hide")
    await userEvent.click(id("button"))
    await settled()
    await userEvent.click(id("button"))
    await settled()
    expect(shown()).toBe(false)
    expect(toggles).toEqual([true, false])
  })

  it("closes from a button in the panel, with the focus back on its own", async () => {
    put()
    await settled()
    id("button").focus()
    await userEvent.keyboard("{Enter}")
    await settled()
    id("close").focus()
    await userEvent.keyboard("{Enter}")
    await settled()

    expect(shown()).toBe(false)
    expect(id("host").hasAttribute("open")).toBe(false)
    expect(document.activeElement?.id).toBe("button")
  })

  it("closes on a real click outside, once", async () => {
    put()
    await settled()
    await userEvent.click(id("button"))
    await settled()
    await userEvent.click(id("outside"))
    await settled()

    expect(shown()).toBe(false)
    expect(toggles).toEqual([true, false])
  })

  it("finds the button by popovertarget, whatever stands before it", async () => {
    mount(`<lt-popover>
        <button type="button" id="other">Save</button>
        <button type="button" id="button" popovertarget="menu">Actions</button>
        <div class="lt-popover" id="menu" popover>Content</div>
      </lt-popover>`)
    await settled()
    expect(id("other").hasAttribute("aria-expanded")).toBe(false)
    expect(id("button").getAttribute("aria-controls")).toBe("menu")
  })

  it("still submits the form when the button says so", async () => {
    mount(`<form id="form"><lt-popover>
        <button type="submit" id="button" popovertarget="menu">Send</button>
        <div class="lt-popover" id="menu" popover>Content</div>
      </lt-popover></form>`)
    await settled()
    let submitted = 0
    id("form").addEventListener("submit", (event) => {
      submitted++
      event.preventDefault()
    })
    id("button").click()
    await settled()
    expect(submitted).toBe(1)
  })

  it("keeps a panel that was opened before the component came", async () => {
    put("lt-popover-late")
    await userEvent.click(id("button"))
    await settled()
    expect(shown(), "the browser opened it").toBe(true)

    defineLtPopover("lt-popover-late")
    await settled()

    expect(shown()).toBe(true)
    expect(id("button").getAttribute("aria-expanded")).toBe("true")
    expect(toggles).toEqual([true])
    const button = id("button").getBoundingClientRect()
    const panel = id("menu").getBoundingClientRect()
    expect(Math.abs(panel.left - button.left)).toBeLessThan(1.5)
    expect(Math.abs(panel.top - (button.bottom + 4))).toBeLessThan(1.5)

    await userEvent.click(id("button"))
    await settled()
    expect(shown()).toBe(false)
  })

  it("opens on the click the component came in the middle of", async () => {
    put("lt-popover-midway")
    id("button").addEventListener(
      "click",
      () => defineLtPopover("lt-popover-midway"),
      { once: true },
    )
    await userEvent.click(id("button"))
    await settled()

    expect(shown()).toBe(true)
    expect(id("host").hasAttribute("open")).toBe(true)
    expect(id("button").getAttribute("aria-expanded")).toBe("true")
    expect(toggles).toEqual([true])
  })
})

/*
 * What stands over the open panel, and is the reader still in it: a popover
 * opened from an item, and a modal dialog.
 */
describe("lt-popover under something opened from its panel", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  const id = (name: string) => document.getElementById(name) as HTMLElement
  const shown = (name: string) => id(name).matches(":popover-open")
  const active = () => document.activeElement?.id
  const box = popover({ id: "menu" })
  let toggles: boolean[] = []

  async function opened(items: string, elsewhere = "", beside = "") {
    mount(`<lt-popover ${attr(box.host)} id="host">
        <button ${attr(box.trigger)} id="button">Actions</button>
        <div ${attr(box.panel)}>${items}</div>${beside}
      </lt-popover>
      <button type="button" id="after">After</button>
      ${elsewhere}`)
    await paint()
    toggles = []
    id("host").addEventListener("popover-toggle", (event) =>
      toggles.push(event.detail.open),
    )
    id("button").focus()
    await userEvent.keyboard("{Enter}")
    await settled()
    expect(shown("menu")).toBe(true)
  }

  const SHARE = `<button type="button" id="share-button" popovertarget="share">Share</button>`
  const PANELS = `<div id="share" popover style="inset: 40% auto auto 40%">
      <button type="button" id="copy">Copy link</button>
      <button type="button" id="more-button" popovertarget="more">More</button>
    </div>
    <div id="more" popover style="inset: 70% auto auto 40%"><button type="button" id="mail">Mail</button></div>`

  it("lets the reader press a button in a popover opened from an item", async () => {
    await opened(SHARE, PANELS)
    await userEvent.click(id("share-button"))
    let copied = 0
    id("copy").addEventListener("click", () => copied++)
    await userEvent.click(id("copy"))
    await settled()
    expect(copied).toBe(1)
    expect([shown("menu"), shown("share")]).toEqual([true, true])

    // And in one opened from that one.
    await userEvent.click(id("more-button"))
    let mailed = 0
    id("mail").addEventListener("click", () => mailed++)
    await userEvent.click(id("mail"))
    await settled()
    expect(mailed).toBe(1)
    expect([shown("menu"), shown("share"), shown("more")]).toEqual([
      true,
      true,
      true,
    ])

    id("after").focus()
    await settled()
    expect([shown("menu"), shown("share"), shown("more")]).toEqual([
      false,
      false,
      false,
    ])
    expect(active()).toBe("after")
  })

  it("lets the keyboard into it, and Escape closes one at a time", async () => {
    await opened(SHARE, PANELS)
    id("share-button").focus()
    await userEvent.keyboard("{Enter}")
    await settled()
    await pressTab()
    expect(active()).toBe("copy")
    expect([shown("menu"), shown("share")]).toEqual([true, true])

    await userEvent.keyboard("{Escape}")
    await settled()
    expect([shown("menu"), shown("share")]).toEqual([true, false])
    await userEvent.keyboard("{Escape}")
    await settled()
    expect(shown("menu")).toBe(false)
    expect(active()).toBe("button")
  })

  it("closes the popover opened from an item first, with the focus still on the item", async () => {
    await opened(SHARE, PANELS)
    id("share-button").focus()
    await userEvent.keyboard("{Enter}")
    await userEvent.keyboard("{Escape}")
    await settled()
    expect([shown("menu"), shown("share")]).toEqual([true, false])
    expect(active()).toBe("share-button")
  })

  it("gives the focus back one step at a time on Escape", async () => {
    await opened(SHARE, PANELS)
    const steps: (string | undefined)[] = []
    for (const name of ["share-button", "more-button"]) {
      id(name).focus()
      await userEvent.keyboard("{Enter}")
    }
    id("mail").focus()
    await settled()
    expect(shown("more")).toBe(true)
    for (let i = 0; i < 3; i++) {
      await userEvent.keyboard("{Escape}")
      await settled()
      steps.push(active())
    }
    expect(steps).toEqual(["more-button", "share-button", "button"])
    expect(shown("menu")).toBe(false)
  })

  it("gives the focus back one step at a time on Escape in a shadow root", async () => {
    // `document.activeElement` is the shadow host there, wherever in the
    // root the focus is, and it is always shown.
    mount(`<div id="shadow-host"></div>`)
    const root = id("shadow-host").attachShadow({ mode: "open" })
    root.innerHTML = `<lt-popover ${attr(box.host)} id="host">
        <button ${attr(box.trigger)} id="button">Actions</button>
        <div ${attr(box.panel)}>${SHARE}</div>
      </lt-popover>
      ${PANELS}`
    await paint()
    const get = (name: string) => root.getElementById(name) as HTMLElement
    get("button").focus()
    await userEvent.keyboard("{Enter}")
    await settled()
    for (const name of ["share-button", "more-button"]) {
      get(name).focus()
      await userEvent.keyboard("{Enter}")
    }
    get("mail").focus()
    await settled()
    expect(get("more").matches(":popover-open")).toBe(true)
    const steps: (string | undefined)[] = []
    for (let i = 0; i < 3; i++) {
      await userEvent.keyboard("{Escape}")
      await settled()
      steps.push(root.activeElement?.id)
    }
    expect(steps).toEqual(["more-button", "share-button", "button"])
    expect(get("menu").matches(":popover-open")).toBe(false)
  })

  it("gives the focus back to the button of a popover inside one opened from an item", async () => {
    const inner = popover({ id: "inner" })
    await opened(
      SHARE,
      `<div id="share" popover>
        <lt-popover ${attr(inner.host)} id="inner-host">
          <button ${attr(inner.trigger)} id="inner-button">Help</button>
          <div ${attr(inner.panel)}><button type="button" id="ok">OK</button></div>
        </lt-popover>
      </div>`,
    )
    const steps: (string | undefined)[] = []
    for (const name of ["share-button", "inner-button"]) {
      id(name).focus()
      await userEvent.keyboard("{Enter}")
    }
    id("ok").focus()
    await settled()
    expect(shown("inner")).toBe(true)
    for (let i = 0; i < 3; i++) {
      await userEvent.keyboard("{Escape}")
      await settled()
      steps.push(active())
    }
    expect(steps).toEqual(["inner-button", "share-button", "button"])
  })

  it("closes a popover inside one opened from an item when the focus goes back to the menu", async () => {
    const inner = popover({ id: "inner" })
    await opened(
      SHARE,
      `<div id="share" popover>
        <lt-popover ${attr(inner.host)} id="inner-host">
          <button ${attr(inner.trigger)} id="inner-button">Help</button>
          <div ${attr(inner.panel)}><button type="button" id="ok">OK</button></div>
        </lt-popover>
      </div>`,
    )
    for (const name of ["share-button", "inner-button"]) {
      id(name).focus()
      await userEvent.keyboard("{Enter}")
    }
    id("ok").focus()
    id("share-button").focus()
    await settled()
    expect([shown("menu"), shown("inner")]).toEqual([true, false])
    expect(active()).toBe("share-button")
  })

  it("keeps the dialog it all stands in on Escape", async () => {
    mount(`<dialog id="job">
        <lt-popover ${attr(box.host)} id="host">
          <button ${attr(box.trigger)} id="button">Actions</button>
          <div ${attr(box.panel)}>${SHARE}</div>
        </lt-popover>
        ${PANELS}
      </dialog>`)
    const dialog = id("job") as HTMLDialogElement
    dialog.showModal()
    await settled()
    id("button").focus()
    await userEvent.keyboard("{Enter}")
    await settled()
    id("share-button").focus()
    await userEvent.keyboard("{Enter}")
    id("copy").focus()
    await settled()
    expect([shown("menu"), shown("share")]).toEqual([true, true])

    await userEvent.keyboard("{Escape}")
    await settled()
    expect(dialog.open).toBe(true)
    expect([shown("menu"), shown("share")]).toEqual([false, false])
    expect(active()).toBe("button")
    dialog.close()
  })

  it("lets the app open it from an item with showPopover", async () => {
    await opened(
      `<button type="button" id="share-button">Share</button>`,
      PANELS,
    )
    id("share-button").addEventListener("click", () =>
      (
        id("share") as unknown as {
          showPopover(options: { source: HTMLElement }): void
        }
      ).showPopover({ source: id("share-button") }),
    )
    await userEvent.click(id("share-button"))
    // An engine that does not take `source` closes the menu for it.
    const kept = shown("menu")
    let copied = 0
    id("copy").addEventListener("click", () => copied++)
    await userEvent.click(id("copy"))
    await settled()
    expect(copied).toBe(1)
    expect([shown("menu"), shown("share")]).toEqual([kept, true])
  })

  it("says the panel is closed when a dialog beside it closed it", async () => {
    await opened(
      `<button type="button" id="delete">Delete</button>`,
      "",
      `<dialog id="confirm"><button type="button" id="ok">OK</button></dialog>`,
    )
    id("delete").focus()
    const dialog = id("confirm") as HTMLDialogElement
    dialog.showModal()
    await settled()
    expect(shown("menu")).toBe(false)
    expect(id("host").hasAttribute("open")).toBe(false)
    expect(id("button").getAttribute("aria-expanded")).toBe("false")
    expect(toggles).toEqual([true, false])

    dialog.close()
    await settled()
    expect(active()).toBe("button")
    await userEvent.keyboard("{Enter}")
    await settled()
    expect(shown("menu")).toBe(true)
  })
})

describe("lt-popover in React", () => {
  const box = ltReact.popover({ id: "menu" })
  const App = ({ tag, name }: { tag: string; name: string }) =>
    h(
      tag,
      { id: "host", ...box.host },
      h("button", { id: "button", ...box.trigger, type: "button" }, name),
      h(
        "ul",
        box.panel,
        h("li", null, h("button", { type: "button", id: "item" }, "Archive")),
      ),
    )
  const id = (name: string) => document.getElementById(name) as HTMLElement
  const shown = () => id("menu").matches(":popover-open")

  it("hydrates without a word, and stays open when the app renders again", async () => {
    defineLtPopover()
    const errors: string[] = []
    const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
      errors.push(args.map(String).join(" "))
    })
    const surface = mount(
      renderToString(h(App, { tag: "lt-popover", name: "Actions" })),
    )
    expect(id("button").getAttribute("popovertarget")).toBe("menu")
    await settled()
    const root = hydrateRoot(
      surface,
      h(App, { tag: "lt-popover", name: "Actions" }),
    )
    await settled()

    await userEvent.click(id("button"))
    await settled()
    id("item").focus()
    root.render(h(App, { tag: "lt-popover", name: "Actions, 2 new" }))
    await settled()

    expect(id("button").textContent).toBe("Actions, 2 new")
    expect(shown()).toBe(true)
    expect(document.activeElement?.id).toBe("item")
    expect(errors).toEqual([])
    spy.mockRestore()
    root.unmount()
  })

  it("keeps a panel that was opened before React and the component came", async () => {
    // React says that the open panel is not what the server sent, and lets it
    // be. That is said in development only, and is right.
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    const app = h(App, { tag: "lt-popover-in-react", name: "Actions" })
    const surface = mount(renderToString(app))
    await userEvent.click(id("button"))
    expect(shown()).toBe(true)

    defineLtPopover("lt-popover-in-react")
    const root = hydrateRoot(surface, app)
    await settled()
    expect(shown()).toBe(true)

    await userEvent.click(id("button"))
    await settled()
    expect(shown()).toBe(false)
    spy.mockRestore()
    root.unmount()
  })
})

/*
 * A control in the panel that says it has a popover elsewhere open, as
 * `aria-expanded` with `aria-controls` does, did not open it: the server
 * left the attributes, or a script opened the popover. Only a popover shown
 * from an element in the panel, as the card of an `<lt-term>` whose word is
 * in it, is part of the panel.
 */
describe("lt-popover and an open popover a control in its panel names", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  const id = (name: string) => document.getElementById(name) as HTMLElement

  it("closes on a press in it when the control did not open it", async () => {
    mount(`<lt-popover id="host">
        <button class="lt-button" type="button" id="button">Actions</button>
        <div class="lt-popover" id="menu"><button type="button" id="stale" aria-expanded="true" aria-controls="other">Details</button></div>
      </lt-popover>
      <div id="other" popover="manual"><button type="button" id="inside">Inside</button></div>`)
    await paint()
    ;(id("host") as LtPopover).show()
    await settled()
    id("other").showPopover()
    await settled()
    expect(id("menu").matches(":popover-open")).toBe(true)

    await userEvent.click(id("inside"))
    await settled()
    expect(id("menu").matches(":popover-open")).toBe(false)
    id("other").hidePopover()
  })
})

/*
 * A popover moved into another document of the same origin, as an app does
 * with an `<iframe>` or a Document Picture-in-Picture window: `append()`
 * adopts it, and the element runs its callbacks again there. The button still
 * opened and closed the panel, but the focus going on past it, a click
 * outside and Escape were not heard: the listeners were on the `document` of
 * the window whose script defined the element.
 */
describe("lt-popover in another document", () => {
  beforeAll(() => {
    defineLtPopover()
  })

  /** The menu, in the page or moved into a frame, and open. */
  async function opened(moved: boolean) {
    const box = popover({ id: "menu" })
    mount(`<div id="block">
      <lt-popover ${attr(box.host)} id="menu-host">
        <button ${attr(box.trigger)} class="lt-button" id="menu-button">Actions</button>
        <div ${attr(box.panel)}><button type="button" id="first">Archive</button></div>
      </lt-popover>
      <button type="button" id="after">After</button>
    </div>`)
    const block = document.getElementById("block") as HTMLElement
    const into = moved ? await frameDocument() : document
    if (moved) into.body.append(block)
    await settled()
    const find = (name: string) => into.getElementById(name) as HTMLElement
    const host = find("menu-host") as LtPopover
    host.show()
    await settled()
    find("first").focus()
    await settled()
    expect(find("menu").matches(":popover-open")).toBe(true)
    return { into, find, host, block }
  }

  const click = (target: Element) =>
    target.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true, button: 0 }),
    )

  for (const [where, moved] of [
    ["in the page", false],
    ["moved into an iframe", true],
  ] as const) {
    it(`closes when the focus goes on past it, ${where}`, async (context) => {
      if (moved && !(await keepsComponents())) return context.skip()
      const { into, find } = await opened(moved)
      find("after").focus()
      await settled()

      expect(into.activeElement?.id).toBe("after")
      expect(find("menu").matches(":popover-open")).toBe(false)
    })

    it(`closes on a click outside, ${where}`, async (context) => {
      if (moved && !(await keepsComponents())) return context.skip()
      const { find } = await opened(moved)
      click(find("after"))
      await settled()

      expect(find("menu").matches(":popover-open")).toBe(false)
    })

    it(`gives the focus back to the button on Escape, ${where}`, async (context) => {
      if (moved && !(await keepsComponents())) return context.skip()
      const { into, find } = await opened(moved)
      find("first").dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      )
      await settled()

      expect(find("menu").matches(":popover-open")).toBe(false)
      expect(into.activeElement?.id).toBe("menu-button")
    })
  }

  it("stops listening to the frame when it is moved back into the page", async (context) => {
    if (!(await keepsComponents())) return context.skip()
    const { into, host, block } = await opened(true)
    const outside = into.createElement("button")
    into.body.append(outside)
    document.getElementById("lt-test-surface")?.append(block)
    await settled()
    host.show()
    await settled()
    expect(document.getElementById("menu")?.matches(":popover-open")).toBe(true)

    click(outside)
    await settled()

    expect(document.getElementById("menu")?.matches(":popover-open")).toBe(true)
    host.hide()
  })
})
