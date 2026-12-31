/// <reference path="../../../types/css.d.ts" />

import { createElement as h } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest"
import { userEvent } from "vitest/browser"

import { lt as ltReact } from "../../../react"
import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { color } from "../../../testing/color"
import { attr, onItsTags } from "../../../testing/markup"
import { datastarPatch, morph } from "../../../testing/update"
import { defineLtToast, type LtToast, showToast } from "./lt-toast"
import { toast as ltToast } from "./toast"

import "../../../tokens/tokens.css"
import "./toast.css"

/**
 * Long enough for a status element just made to have stood the tenth of a
 * second the component waits before it writes a text into it.
 */
const announced = () => new Promise((done) => setTimeout(done, 200))

async function paint() {
  const toast = document.querySelector("lt-toast") as LtToast
  await customElements.whenDefined("lt-toast")
  await waitForPaint()
  return toast
}

describe("lt-toast", () => {
  beforeAll(() => {
    defineLtToast()
  })

  beforeEach(async () => {
    mount(`<lt-toast></lt-toast>`)
    await paint()
  })

  /** The live regions in and around the region. */
  const liveIn = (toast: Element) =>
    [toast, ...toast.querySelectorAll("*")].filter((node) =>
      node.matches("[role=status], [role=alert], [role=log], [aria-live]"),
    )

  it("announces through a polite status element of its own, not an alert that interrupts", async () => {
    const toast = await paint()
    // Nothing until there is something to announce, so a server renderer
    // finds the region as it sent it.
    expect(liveIn(toast)).toHaveLength(0)
    expect(toast.childNodes).toHaveLength(0)
    toast.show("Relay 14 is back")

    // A message in the corner should not interrupt what the screen reader is
    // doing. The region itself is not live: its messages have buttons.
    const live = liveIn(toast)
    expect(live).toHaveLength(1)
    const status = live[0] as HTMLElement
    expect(status).not.toBe(toast)
    expect(status.getAttribute("role")).toBe("status")
    expect(status.getAttribute("aria-live")).toBe("polite")
    // Only the new text is read, not every message still there.
    expect(status.getAttribute("aria-atomic")).toBe("false")
    expect(status.getBoundingClientRect().width).toBeLessThanOrEqual(1)
  })

  /*
   * The message was added to a live region with its close button in it,
   * so the button was announced with it: "… Try again. Close message" in
   * VoiceOver, and "…Try again.×" through AT-SPI.
   */
  it("announces the text of a message alone, without its close button", async () => {
    const toast = await paint()
    const message = toast.show("Relay 14 refused the restart. Try again.", {
      color: "danger",
      duration: 0,
    })

    const live = liveIn(toast)
    expect(live).toHaveLength(1)
    // Not at once: a live region made with its text in it is not read.
    expect(live[0]?.textContent).toBe("")
    await announced()
    expect(live[0]?.textContent?.trim()).toBe(
      "Relay 14 refused the restart. Try again.",
    )
    expect(live[0]?.querySelector("button")).toBeNull()
    // The visible message is in no live region.
    for (const region of live) expect(region.contains(message)).toBe(false)
    // And its button is still there, to be reached and named.
    const close = message.querySelector(".lt-toast__close") as HTMLElement
    close.focus()
    expect(document.activeElement).toBe(close)
    expect(close.getAttribute("aria-label")).toBe("Close message")
  })

  it("announces each message as it comes, also the same text twice", async () => {
    const toast = await paint()
    toast.show("Relay 14 is back", { duration: 0 })
    toast.show("Relay 14 is back", { duration: 0 })
    await announced()
    toast.show("Relay 14 is back", { duration: 0 })
    const status = liveIn(toast)[0] as HTMLElement
    // The third at once, since the status element has stood long enough.
    expect([...status.children].map((line) => line.textContent)).toEqual([
      "Relay 14 is back",
      "Relay 14 is back",
      "Relay 14 is back",
    ])
  })

  it("takes the text of a message out of the status element when it goes", async () => {
    const toast = await paint()
    const message = toast.show("Relay 14 is back", { duration: 0 })
    toast.show("Relay 9 is back", { duration: 0 })
    toast.dismiss(message)
    await announced()
    const status = liveIn(toast)[0] as HTMLElement
    // Not even once, when it went before its text was written.
    expect(status.textContent?.trim()).toBe("Relay 9 is back")
    const third = toast.show("Relay 3 is back", { duration: 0 })
    toast.dismiss(third)
    expect(status.textContent?.trim()).toBe("Relay 9 is back")
    toast.clear()
    expect(status.textContent?.trim()).toBe("")
  })

  it("shows a message with a close button", async () => {
    const toast = await paint()
    const message = toast.show("Someone is on the wire in sector 3", {
      color: "success",
    })

    expect(message.textContent).toContain("Someone is on the wire in sector 3")
    expect(message.dataset.color).toBe("success")

    const close = message.querySelector(".lt-toast__close") as HTMLElement
    // The close button is always there. A message that only disappears by
    // itself is gone before a slow reader gets to it.
    expect(close.getAttribute("aria-label")).toBe("Close message")
  })

  it("writes the message and the close button on the tags the manifest names", async () => {
    const toast = await paint()
    const message = toast.show("The floor plans have been uploaded")
    const close = message.querySelector(".lt-toast__close") as HTMLElement

    // No page shows these, since the component writes them, so the component
    // is the witness that `tags` in the manifest is right.
    expect(onItsTags(message, "lt-toast__message")).toBe(true)
    expect(onItsTags(close, "lt-toast__close")).toBe(true)
    const status = toast.querySelector(".lt-toast__status") as HTMLElement
    expect(onItsTags(status, "lt-toast__status")).toBe(true)
  })

  it("removes the message when the close button is pressed", async () => {
    const toast = await paint()
    const message = toast.show("The attachment has been uploaded")
    const close = message.querySelector(".lt-toast__close") as HTMLElement

    close.click()

    expect(toast.querySelectorAll(".lt-toast__message")).toHaveLength(0)
  })

  it("keeps a message when the duration is zero", async () => {
    const toast = await paint()
    toast.show("Stays", { duration: 0 })

    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(toast.querySelectorAll(".lt-toast__message")).toHaveLength(1)
  })

  it("removes the message when the duration has passed", async () => {
    const toast = await paint()
    toast.show("Disappears", { duration: 40 })

    await new Promise((resolve) => setTimeout(resolve, 120))

    expect(toast.querySelectorAll(".lt-toast__message")).toHaveLength(0)
  })

  it("has no accessibility violations", async () => {
    const toast = await paint()
    toast.show("Someone is on the wire in sector 3", {
      color: "success",
      duration: 0,
    })

    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("lt-toast keeps the pause and focus", () => {
  beforeAll(() => {
    defineLtToast()
  })

  /*
   * The pause lasts while either the pointer or the focus is in the
   * message, and ends only when both have left. The pause was once two
   * independent pairs: the mouse leaving restarted the clock while focus
   * was in the message, and the message disappeared from under the user.
   * A real pointer and real focus, on the test's own clock. A second was
   * not enough on the machine's: with the whole suite running, Playwright
   * took longer than that to move the pointer, the message timed out on
   * the way, and the hover waited for an element that was gone.
   */
  const DURATION = 1000
  const wait = async (ms: number) => {
    vi.advanceTimersByTime(ms)
  }

  for (const [order, first, second] of [
    ["the mouse leaves first, while the focus stays", "pointer", "focus"],
    ["the focus leaves first, while the mouse stays", "focus", "pointer"],
  ] as const)
    it(`keeps the pause until both the mouse and focus have left the message, when ${order}`, async () => {
      mount(`<button id="other">Other</button><lt-toast></lt-toast>`)
      const toast = await paint()
      vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "performance"],
      })
      onTestFinished(() => {
        vi.useRealTimers()
      })
      const message = toast.show("Saved", { duration: DURATION })
      const close = message.querySelector("button") as HTMLElement
      const other = document.getElementById("other") as HTMLElement
      const shown = () => toast.querySelectorAll(".lt-toast__message").length
      const leave = async (what: "pointer" | "focus") => {
        if (what === "pointer") await userEvent.hover(other)
        else other.focus()
        await waitForPaint()
      }

      await userEvent.hover(message)
      close.focus()
      await leave(first)
      await wait(DURATION * 1.5)
      expect(shown(), `held with the ${second} in it`).toBe(1)

      await leave(second)
      await wait(DURATION * 0.5)
      expect(shown(), "still there half its time after both left").toBe(1)
      await wait(DURATION)
      await waitForPaint()
      expect(shown(), "gone once its time has passed").toBe(0)
    })

  it("moves focus to the neighbouring message when the one with focus is closed", async () => {
    mount(`<lt-toast></lt-toast>`)
    const toast = await paint()
    const oldest = toast.show("First", { duration: 0 })
    const middle = toast.show("Second", { duration: 0 })
    toast.show("Third", { duration: 0 })
    const close = middle.querySelector("button") as HTMLElement

    close.focus()
    close.click()

    expect(toast.querySelectorAll(".lt-toast__message")).toHaveLength(2)
    // The one below, that is the older one, not the newest at the top.
    expect(document.activeElement).toBe(oldest.querySelector("button"))
  })

  it("treats duration=0 on the element as keeping the messages", async () => {
    mount(`<lt-toast duration="0"></lt-toast>`)
    const toast = await paint()
    toast.show("Stays")
    await new Promise((r) => setTimeout(r, 50))
    expect(toast.querySelectorAll(".lt-toast__message")).toHaveLength(1)
  })

  it("treats an empty duration as the default", async () => {
    // `Number("")` is 0, and `<lt-toast duration>` kept the messages.
    mount(`<lt-toast duration></lt-toast>`)
    const toast = await paint()
    expect(toast.duration).toBe(6000)
  })

  it("leaves the region without a role, a live setting or a name, from the builder function or the component", async () => {
    // The component's status element is live; the region with the buttons
    // is not. Safari announces nothing put into a named live region.
    mount(`<lt-toast></lt-toast>`)
    const toast = await paint()
    const names = [
      "role",
      "aria-live",
      "aria-atomic",
      "aria-label",
      "aria-labelledby",
      "title",
    ]
    for (const name of names) {
      expect(toast.hasAttribute(name), name).toBe(false)
      expect(Object.keys(ltToast().host), name).not.toContain(name)
    }
  })

  it("gives an unknown colour no border", async () => {
    mount(`<lt-toast></lt-toast>`)
    const toast = await paint()
    const message = toast.show("Odd", {
      color: "purple" as unknown as "success",
      duration: 0,
    })
    expect(message.hasAttribute("data-color")).toBe(false)
  })

  it("removes all of them with clear()", async () => {
    mount(`<lt-toast></lt-toast>`)
    const toast = await paint()
    toast.show("One", { duration: 0 })
    toast.show("Two", { duration: 0 })
    toast.clear()
    expect(toast.querySelectorAll(".lt-toast__message")).toHaveLength(0)
  })
})

describe("a region registered late", () => {
  it("stays where it stood, with its content, and gets its status element last, with the first message", async () => {
    mount(
      `<p id="before"></p><lt-toast-bare><b id="inside"></b></lt-toast-bare><p id="after"></p>`,
    )
    const element = document.querySelector("lt-toast-bare") as LtToast
    const inside = document.getElementById("inside")
    await waitForPaint()
    let inserted = 0
    const watch = new MutationObserver((records) => {
      inserted += records.filter((r) =>
        [...r.addedNodes].includes(element),
      ).length
    })
    watch.observe(document.body, { childList: true, subtree: true })

    defineLtToast("lt-toast-bare")
    await waitForPaint()
    watch.disconnect()

    // Not put back where it stands, as when the region itself was live.
    expect(inserted).toBe(0)
    expect(element.hasAttribute("role")).toBe(false)
    expect(element.previousElementSibling?.id).toBe("before")
    expect(element.nextElementSibling?.id).toBe("after")
    expect(element.firstElementChild).toBe(inside)
    expect(element.children).toHaveLength(1)
    const message = element.show("Relay 14 is back")
    expect(message.querySelector("button")).not.toBeNull()
    expect(element.lastElementChild?.getAttribute("role")).toBe("status")
  })
})

/*
 * A tag name registered late. `lt-toast` has already taken the constructor,
 * so `defineLtToast("lt-toast-late")` registers a subclass of it.
 */
describe("showToast() waits for the registration", () => {
  it("shows the message only once the element is upgraded", async () => {
    mount(`<lt-toast-late></lt-toast-late>`)
    const element = document.querySelector("lt-toast-late") as Element

    let done = false
    const promise = showToast(element, "Relay 14 is back", {
      color: "success",
    }).then((message) => {
      done = true
      return message
    })
    await waitForPaint()
    expect(done).toBe(false)
    expect(element.querySelector(".lt-toast__message")).toBeNull()

    defineLtToast("lt-toast-late")

    const message = await promise
    expect(element.contains(message)).toBe(true)
    expect(message.getAttribute("data-color")).toBe("success")
    expect(message.textContent).toContain("Relay 14 is back")
  })
})

describe("lt-toast under another tag name", () => {
  it("is still fixed in the corner", async () => {
    /*
     * The position was on the element name, so a region registered as
     * anything other than `lt-toast` ended up in normal flow. It is now on
     * the class, which the component sets itself.
     */
    defineLtToast("other-toast")
    mount("<other-toast></other-toast>")
    await customElements.whenDefined("other-toast")
    const region = document.querySelector("other-toast") as LtToast

    region.show("Saved")

    expect(region.classList.contains("lt-toast")).toBe(true)
    expect(getComputedStyle(region).position).toBe("fixed")
    expect(region.querySelectorAll(".lt-toast__message")).toHaveLength(1)
  })

  it("gives the host the class from the builder function", () => {
    expect(ltToast().host.class).toBe("lt-toast")
    expect(ltToast().message.class).toBe("lt-toast__message")
  })
})

describe("lt-toast, focus and name", () => {
  beforeAll(() => {
    defineLtToast()
  })

  it("sends focus back where it came from when all messages are removed", () => {
    // Before, focus fell to `body`, and the next Tab started at the top of the page.
    mount(
      `<button id="outside">Save</button><lt-toast duration="0"></lt-toast>`,
    )
    const region = document.querySelector("lt-toast") as LtToast
    const outside = document.getElementById("outside") as HTMLButtonElement
    const message = region.show("Saved")
    outside.focus()
    ;(message.querySelector("button") as HTMLButtonElement).focus()

    region.clear()

    expect(document.activeElement).toBe(outside)
  })

  it("sends focus back when the last message is closed", () => {
    mount(
      `<button id="outside">Save</button><lt-toast duration="0"></lt-toast>`,
    )
    const region = document.querySelector("lt-toast") as LtToast
    const outside = document.getElementById("outside") as HTMLButtonElement
    const message = region.show("Saved")
    outside.focus()
    const close = message.querySelector("button") as HTMLButtonElement
    close.focus()

    close.click()

    expect(document.activeElement).toBe(outside)
  })

  it("forgets where focus came from when it leaves the region", () => {
    // Before, focus later came back to an element the user left long ago,
    // and the page scrolled there.
    mount(`
      <button id="a">A</button><button id="b">B</button>
      <lt-toast duration="0"></lt-toast>`)
    const region = document.querySelector("lt-toast") as LtToast
    const a = document.getElementById("a") as HTMLButtonElement
    const b = document.getElementById("b") as HTMLButtonElement
    const message = region.show("Saved")
    const close = message.querySelector("button") as HTMLButtonElement
    a.focus()
    close.focus()
    b.focus()
    ;(document.activeElement as HTMLElement).blur()

    close.focus()
    close.click()

    expect(document.activeElement).not.toBe(a)
  })

  /*
   * The region as `lt.toast()` wrote it before 1.0: a live region of its
   * own, around the component's status element. A message was then read
   * twice, the second time with its close button.
   */
  it("warns about the live region lt.toast() wrote before 1.0, and leaves it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      mount(
        `<lt-toast role="status" aria-live="polite" aria-atomic="false"></lt-toast>`,
      )
      const region = document.querySelector("lt-toast") as LtToast
      // The warning waits for the page to settle: the parser, then two frames.
      await waitForPaint()
      await waitForPaint()
      region.show("Saved")
      await waitForPaint()
      await waitForPaint()

      const said = warn.mock.calls.map((call) => String(call[0]))
      expect(said).toHaveLength(1)
      expect(said[0]).toContain("role, aria-live, aria-atomic")
      // Never removed: the attributes are the markup's.
      expect(region.getAttribute("role")).toBe("status")
    } finally {
      warn.mockRestore()
    }
  })

  it("warns about a live setting written after it connected, when a message is shown", async () => {
    // A framework can fill in the attributes in a later step.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      mount(`<lt-toast></lt-toast>`)
      const region = document.querySelector("lt-toast") as LtToast
      await waitForPaint()
      region.setAttribute("aria-live", "polite")
      region.show("Saved")
      await waitForPaint()
      await waitForPaint()
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("the region has aria-live"),
        region,
      )
    } finally {
      warn.mockRestore()
    }
  })

  it("does not warn about the region lt.toast() writes", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      mount(`<lt-toast ${attr(ltToast().host)}></lt-toast>`)
      const region = document.querySelector("lt-toast") as LtToast
      await waitForPaint()
      region.show("Saved")
      await waitForPaint()
      await waitForPaint()
      expect(warn).not.toHaveBeenCalled()
    } finally {
      warn.mockRestore()
    }
  })
})

/*
 * The region in a shadow root, as in every preview in the documentation.
 * `document.activeElement` then points to the shadow host, not the close
 * button, and the component believed no message had focus: focus fell to
 * `body` instead of to the neighbouring message or where it came from.
 */
describe("lt-toast in a shadow root", () => {
  beforeAll(() => {
    defineLtToast()
  })

  function mountInShadow() {
    mount(`<button id="outside">Save</button><div id="host"></div>`)
    const host = document.getElementById("host") as HTMLElement
    const root = host.attachShadow({ mode: "open" })
    root.innerHTML = `<lt-toast duration="0"></lt-toast>`
    const region = root.querySelector("lt-toast") as LtToast
    const outside = document.getElementById("outside") as HTMLButtonElement
    return { root, region, outside }
  }

  it("moves focus to the neighbouring message", () => {
    const { root, region } = mountInShadow()
    const oldest = region.show("First")
    const newest = region.show("Second")
    const close = newest.querySelector("button") as HTMLButtonElement

    close.focus()
    close.click()

    expect(root.activeElement).toBe(oldest.querySelector("button"))
  })

  it("sends focus back when the last message is closed", () => {
    const { region, outside } = mountInShadow()
    const message = region.show("Saved")
    const close = message.querySelector("button") as HTMLButtonElement
    outside.focus()
    close.focus()

    close.click()

    expect(document.activeElement).toBe(outside)
  })

  it("sends focus back when all messages are removed", () => {
    const { region, outside } = mountInShadow()
    const message = region.show("Saved")
    outside.focus()
    ;(message.querySelector("button") as HTMLButtonElement).focus()

    region.clear()

    expect(document.activeElement).toBe(outside)
  })
})

/*
 * The messages and what happens to them from outside the component.
 *
 * A message can be in the region without `show()` having made it: the
 * server may patch one in, if it writes the message and its close button as
 * the component does, and a page restored from history comes back with the
 * messages it had, under an element that made none of them. Its close button
 * closes it all the same.
 *
 * And an update can take the messages away. The region asks to be left
 * alone with `data-ignore-morph`, and a morph that does not know that word
 * removes every child the server did not send. A message the component
 * showed and the user has not closed is still to be read: it is back, the
 * same node in the same place, until it is closed or its time is out. A
 * message the server wrote is the server's to take away.
 */
describe("lt-toast and messages from outside, and updates that take messages away", () => {
  beforeAll(() => {
    defineLtToast()
  })

  /** A message as `show()` writes it, written by someone else. */
  const written = (text: string) =>
    `<div class="lt-toast__message"><span>${text}</span><button type="button" class="lt-toast__close" aria-label="Close message">×</button></div>`
  const messages = (region: Element) => [
    ...region.querySelectorAll<HTMLElement>(".lt-toast__message"),
  ]
  const texts = (region: Element) =>
    messages(region).map(
      (message) => message.querySelector("span")?.textContent,
    )
  const closeOf = (message: Element) =>
    message.querySelector(".lt-toast__close") as HTMLButtonElement

  /** The region as the builder function writes it, with a button before it and what the page is told. */
  async function region(inner = "") {
    mount(
      `<button id="outside" type="button">Save</button><lt-toast ${attr(ltToast().host)}>${inner}</lt-toast>`,
    )
    await customElements.whenDefined("lt-toast")
    await waitForPaint()
    const toast = document.querySelector("lt-toast") as LtToast
    const told = { dismissed: 0 }
    toast.addEventListener("toast-dismiss", () => {
      told.dismissed += 1
    })
    return {
      toast,
      told,
      outside: document.getElementById("outside") as HTMLButtonElement,
    }
  }
  /** Long enough for the component to see what was done to it and to act. */
  async function settled() {
    for (let frame = 0; frame < 3; frame++) await waitForPaint()
  }
  /** What goes wrong in the page while `during` runs. */
  async function faultsDuring(during: () => Promise<void>): Promise<string[]> {
    const faults: string[] = []
    const fault = (event: ErrorEvent | PromiseRejectionEvent) =>
      faults.push("message" in event ? event.message : String(event.reason))
    window.addEventListener("error", fault)
    window.addEventListener("unhandledrejection", fault)
    try {
      await during()
      await settled()
    } finally {
      window.removeEventListener("error", fault)
      window.removeEventListener("unhandledrejection", fault)
    }
    return faults
  }

  /** The two ways a message comes to be in the region without `show()`. */
  const ARRIVES: Record<
    string,
    (text: string[]) => Promise<Awaited<ReturnType<typeof region>>>
  > = {
    "was in the markup when the region connected": (text) =>
      region(text.map(written).join("")),
    "was added to the region afterwards": async (text) => {
      const page = await region()
      page.toast.insertAdjacentHTML("afterbegin", text.map(written).join(""))
      await settled()
      return page
    },
  }

  const status = (toast: Element) =>
    toast.querySelector('[role="status"]') as HTMLElement

  it("announces a message added to the region afterwards by its text alone, and takes the text away with it", async () => {
    const page = await region()
    page.toast.insertAdjacentHTML(
      "afterbegin",
      written("Relay 14 is back") + written("Relay 9 is back"),
    )
    await settled()
    await announced()
    expect(
      [...status(page.toast).children].map((line) => line.textContent),
    ).toEqual(["Relay 14 is back", "Relay 9 is back"])
    messages(page.toast)[0]?.remove()
    await settled()
    expect(status(page.toast).textContent).toBe("Relay 9 is back")
  })

  it("does not announce a message that was in the markup when the region connected", async () => {
    const page = await region(written("Relay 14 is back"))
    await settled()
    await announced()
    expect(status(page.toast)).toBeNull()
  })

  /*
   * htmx keeps a copy of the page for its history and brings it back with
   * Back, the status element with it. The region made a second one, and the
   * copied line stayed in the first for good.
   */
  it("takes over a status element copied with the region, without its old text", async () => {
    const copied = `<div class="lt-toast__status" id="lt-toast-status-copied" role="status" aria-live="polite" aria-atomic="false"><p>Relay 14 is back</p></div>`
    const page = await region(written("Relay 14 is back") + copied)
    await settled()
    const all = () => [...page.toast.querySelectorAll(".lt-toast__status")]
    expect(all()).toHaveLength(1)
    expect(all()[0]?.textContent).toBe("")
    page.toast.show("Relay 9 is back", { duration: 0 })
    await announced()
    expect(all()).toHaveLength(1)
    expect(all()[0]?.textContent).toBe("Relay 9 is back")
  })

  /*
   * As a live region, the region announced a text the server changed inside
   * a message, as "Relay 14 is restarting" that becomes "Relay 14 is back".
   * With the status element only added messages were.
   */
  const lines = (toast: Element) =>
    [...(status(toast)?.children ?? [])].map((line) => line.textContent)
  const CHANGES: Record<string, (span: HTMLElement, text: string) => void> = {
    "the text itself": (span, text) => {
      ;(span.firstChild as Text).data = text
    },
    "the nodes in it": (span, text) => {
      span.textContent = text
    },
  }
  for (const [how, arrive] of Object.entries(ARRIVES))
    for (const [what, change] of Object.entries(CHANGES))
      it(`announces a new text written into ${what} of a message that ${how}, and not the same text again`, async () => {
        const page = await arrive(["Relay 14 is restarting"])
        await announced()
        const span = messages(page.toast)[0]?.querySelector(
          "span",
        ) as HTMLElement
        change(span, "Relay 14 is back")
        await settled()
        await announced()
        expect(lines(page.toast)).toEqual(["Relay 14 is back"])
        const line = status(page.toast)?.firstElementChild
        change(span, "Relay 14 is back")
        await settled()
        expect(status(page.toast)?.firstElementChild).toBe(line)
        expect(lines(page.toast)).toEqual(["Relay 14 is back"])
      })

  it("announces a new text the app writes into a message it showed", async () => {
    const page = await region()
    const message = page.toast.show("Relay 14 is restarting", { duration: 0 })
    await announced()
    ;(message.querySelector("span") as HTMLElement).textContent =
      "Relay 14 is back"
    await settled()
    expect(lines(page.toast)).toEqual(["Relay 14 is back"])
  })

  for (const [how, arrive] of Object.entries(ARRIVES)) {
    it(`closes a message that ${how}, on a click on its close button`, async () => {
      const { toast, told } = await arrive(["Saved", "Sent"])
      const [first, second] = messages(toast)
      // The status says the texts a tenth of a second later. Vitest picks a
      // selector for the element when the click starts, by its text if that
      // is unique, and it was not by the time the click ran on a slow runner.
      await announced()

      // A press elsewhere in the message is no press on the button.
      await userEvent.click(first.querySelector("span") as HTMLElement)
      expect(texts(toast)).toEqual(["Saved", "Sent"])
      expect(told.dismissed).toBe(0)

      await userEvent.click(closeOf(first))

      expect(texts(toast), "the messages left").toEqual(["Sent"])
      expect(told.dismissed, "toast-dismiss events").toBe(1)
      expect(second.isConnected).toBe(true)
    })

    for (const key of ["Enter", "Space"])
      it(`closes a message that ${how}, on ${key} on its close button`, async () => {
        const { toast, told } = await arrive(["Saved"])
        closeOf(messages(toast)[0]).focus()

        await userEvent.keyboard(key === "Enter" ? "{Enter}" : " ")

        expect(texts(toast), "the messages left").toEqual([])
        expect(told.dismissed, "toast-dismiss events").toBe(1)
      })

    it(`moves focus on from a closed message that ${how}, as for its own`, async () => {
      const { toast, outside } = await arrive(["Saved", "Sent"])
      const [first, second] = messages(toast)
      outside.focus()
      closeOf(first).focus()

      // The neighbouring message first.
      closeOf(first).click()
      expect(document.activeElement, "focus after the first was closed").toBe(
        closeOf(second),
      )
      // And then back where it came from.
      closeOf(second).click()
      expect(document.activeElement, "focus after the last was closed").toBe(
        outside,
      )
      expect(messages(toast)).toEqual([])
    })
  }

  it("closes a message of its own and one from outside alike, side by side", async () => {
    const { toast, told } = await region(written("From the server"))
    const own = toast.show("From the page", { duration: 0 })
    const [, served] = messages(toast)

    closeOf(served).click()
    expect(texts(toast)).toEqual(["From the page"])
    closeOf(own).click()
    expect(texts(toast)).toEqual([])
    // One for each, and not two for the component's own.
    expect(told.dismissed, "toast-dismiss events").toBe(2)
  })

  // An update takes messages: everything in the region, or one of them.
  it("has its messages back, the same and in order, when the region is emptied", async () => {
    const { toast, told } = await region()
    const shown = [
      toast.show("First", { duration: 0 }),
      toast.show("Second", { duration: 0, color: "success" }),
      toast.show("Third", { duration: 0 }),
    ]
    const before = messages(toast)
    expect(texts(toast)).toEqual(["Third", "Second", "First"])

    const faults = await faultsDuring(async () => {
      toast.replaceChildren()
      expect(messages(toast), "the messages were taken").toEqual([])
    })

    expect(messages(toast), "the messages in the region").toEqual(before)
    expect(told.dismissed, "toast-dismiss events").toBe(0)
    expect(faults, "what went wrong in the page").toEqual([])
    // And they are live: the close button of one closes that one.
    closeOf(shown[1]).click()
    expect(texts(toast)).toEqual(["Third", "First"])
    expect(told.dismissed, "toast-dismiss events").toBe(1)
  })

  for (const [which, index] of [
    ["first", 0],
    ["middle", 1],
    ["last", 2],
  ] as const)
    it(`has a message back in its place when the ${which} of three is removed`, async () => {
      const { toast, told } = await region()
      toast.show("First", { duration: 0 })
      toast.show("Second", { duration: 0 })
      toast.show("Third", { duration: 0 })
      const before = messages(toast)

      before[index].remove()
      await settled()

      expect(messages(toast), "the messages in the region").toEqual(before)
      expect(told.dismissed, "toast-dismiss events").toBe(0)
    })

  it("comes to rest: nothing more happens to the region after the messages are back", async () => {
    const { toast } = await region()
    toast.show("First", { duration: 0 })
    toast.show("Second", { duration: 0 })
    toast.replaceChildren()
    await settled()
    expect(messages(toast).length, "the messages in the region").toBe(2)
    // And their texts written, a moment after the status element came back.
    await announced()

    let changes = 0
    const watch = new MutationObserver((records) => {
      changes += records.length
    })
    watch.observe(toast, { childList: true, subtree: true, attributes: true })
    const faults = await faultsDuring(
      () => new Promise((done) => setTimeout(done, 300)),
    )
    watch.disconnect()

    expect(changes, "changes to the region while nothing was done to it").toBe(
      0,
    )
    expect(faults).toEqual([])
  })

  it("lets a message that was taken and put back go when its time is out, once", async () => {
    const { toast, told } = await region()
    // The test's own clock: on the machine's, the 250 ms could run out in
    // the frames before the first look, on a busy machine.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] })
    try {
      const timed = toast.show("Goes", { duration: 250 })
      const kept = toast.show("Stays", { duration: 0 })

      toast.replaceChildren()
      await settled()
      expect(messages(toast), "the messages in the region").toEqual([
        kept,
        timed,
      ])

      vi.advanceTimersByTime(400)
      await settled()
      expect(messages(toast), "the messages after the time of one").toEqual([
        kept,
      ])
      expect(told.dismissed, "toast-dismiss events").toBe(1)

      // And the one that stays, stays.
      vi.advanceTimersByTime(300)
      expect(messages(toast)).toEqual([kept])
    } finally {
      vi.useRealTimers()
    }
  })

  it("has its messages back when it was emptied out of the document, once it is in again", async () => {
    const { toast, told } = await region()
    const shown = toast.show("Saved", { duration: 0 })
    const parent = toast.parentElement as HTMLElement

    toast.remove()
    toast.replaceChildren()
    parent.append(toast)
    await settled()

    expect(messages(toast), "the messages in the region").toEqual([shown])
    expect(told.dismissed).toBe(0)
  })

  // What does not come back.
  it("does not bring back a message that was dismissed, cleared or timed out", async () => {
    const { toast, told } = await region()
    const dismissed = toast.show("Dismissed", { duration: 0 })
    toast.show("Timed out", { duration: 100 })
    const kept = toast.show("Kept", { duration: 0 })

    toast.dismiss(dismissed)
    await new Promise((done) => setTimeout(done, 250))
    await settled()
    expect(messages(toast)).toEqual([kept])
    expect(told.dismissed, "toast-dismiss events").toBe(2)

    // An update later is no reason to show them again.
    toast.replaceChildren()
    await settled()
    expect(messages(toast), "the messages after an update").toEqual([kept])

    toast.clear()
    await settled()
    toast.replaceChildren()
    await settled()
    expect(messages(toast), "the messages after clear() and an update").toEqual(
      [],
    )
    expect(told.dismissed, "toast-dismiss events").toBe(2)
  })

  it("dismisses a message for good when it is dismissed right after an update took it", async () => {
    // The app asked for a message that was live to be dismissed. That the
    // update got to it a moment before is not the app's to know: the
    // message is gone for good, and the page is told so once.
    const { toast, told } = await region()
    const gone = toast.show("Gone", { duration: 0 })
    const kept = toast.show("Kept", { duration: 0 })

    toast.replaceChildren()
    toast.dismiss(gone)
    await settled()

    expect(messages(toast), "the messages in the region").toEqual([kept])
    expect(told.dismissed, "toast-dismiss events").toBe(1)
    // And not a second time for the same message.
    toast.dismiss(gone)
    expect(told.dismissed, "toast-dismiss events").toBe(1)
  })

  for (const [how, arrive] of Object.entries(ARRIVES))
    it(`leaves a message that ${how} gone when an update takes it`, async () => {
      // The server wrote it, and the server took it away.
      const { toast, told } = await arrive(["From the server"])
      const own = toast.show("From the page", { duration: 0 })
      expect(texts(toast)).toEqual(["From the page", "From the server"])

      toast.replaceChildren()
      await settled()

      expect(messages(toast), "the messages in the region").toEqual([own])
      expect(told.dismissed, "toast-dismiss events").toBe(0)
    })

  /*
   * The same with the updates themselves, and not a stand-in for them. The
   * server's version of the page has the region empty, as the recipe
   * writes it: the messages are the page's and the server knows none.
   */
  const SERVED = `<lt-toast id="messages" ${attr(ltToast().host)}></lt-toast>`
  const PAGE = `<div id="page"><p>Routes</p>${SERVED}</div>`
  /** The served page with two messages showing, and what the page is told. */
  async function served() {
    mount(PAGE)
    await customElements.whenDefined("lt-toast")
    await waitForPaint()
    const toast = document.querySelector("lt-toast") as LtToast
    const told = { dismissed: 0 }
    toast.addEventListener("toast-dismiss", () => {
      told.dismissed += 1
    })
    const oldest = toast.show("First", { duration: 0 })
    const newest = toast.show("Second", { duration: 0, color: "success" })
    expect(messages(toast)).toEqual([newest, oldest])
    return { toast, told, oldest, newest }
  }
  /** The real updates that reach the region with the server's empty version of it. */
  const UPDATES: Record<string, (toast: LtToast) => void> = {
    // idiomorph does not know `data-ignore-morph`, and removes what the
    // server did not send.
    "idiomorph morphs the page around the region": () =>
      morph(document.getElementById("page") as HTMLElement, PAGE),
    "idiomorph morphs the region itself": (toast) => morph(toast, SERVED),
    // Datastar knows the word, and leaves the region alone.
    "Datastar patches the page around the region": () => datastarPatch(PAGE),
    "Datastar patches the region itself": () => datastarPatch(SERVED),
  }
  for (const [how, update] of Object.entries(UPDATES))
    it(`has its messages after ${how}, the same and in order`, async () => {
      const { toast, told, oldest, newest } = await served()

      const faults = await faultsDuring(async () => {
        update(toast)
      })

      expect(
        document.querySelector("lt-toast"),
        "the region is the element it was",
      ).toBe(toast)
      expect(messages(toast), "the messages in the region").toEqual([
        newest,
        oldest,
      ])
      expect(texts(toast)).toEqual(["Second", "First"])
      expect(newest.dataset.color).toBe("success")
      expect(told.dismissed, "toast-dismiss events").toBe(0)
      expect(faults, "what went wrong in the page").toEqual([])

      // And a second update of the same kind leaves them as they are.
      update(toast)
      await settled()
      expect(messages(toast), "the messages after a second update").toEqual([
        newest,
        oldest,
      ])

      closeOf(newest).click()
      expect(messages(toast)).toEqual([oldest])
      expect(told.dismissed, "toast-dismiss events").toBe(1)
    })

  it("puts its own message back first, before a message from outside that stayed", async () => {
    // The newest stands first. The server's message was there before the
    // page showed its own, and the update took only the page's.
    const { toast, told } = await region(written("From the server"))
    const own = toast.show("From the page", { duration: 0 })
    const [, served] = messages(toast)
    expect(texts(toast)).toEqual(["From the page", "From the server"])

    own.remove()
    await settled()

    expect(texts(toast), "the messages in the region, first to last").toEqual([
      "From the page",
      "From the server",
    ])
    expect(messages(toast), "the messages in the region").toEqual([own, served])
    expect(told.dismissed, "toast-dismiss events").toBe(0)
  })

  it("puts its own messages back around one from outside, each where it stood", async () => {
    const { toast } = await region()
    const oldest = toast.show("First", { duration: 0 })
    toast.insertAdjacentHTML("afterbegin", written("From the server"))
    const served = messages(toast)[0]
    const newest = toast.show("Second", { duration: 0 })
    await settled()
    expect(messages(toast)).toEqual([newest, served, oldest])

    newest.remove()
    oldest.remove()
    await settled()

    expect(texts(toast), "the messages in the region, first to last").toEqual([
      "Second",
      "From the server",
      "First",
    ])
    expect(messages(toast), "the messages in the region").toEqual([
      newest,
      served,
      oldest,
    ])
  })

  it("keeps where focus goes as it was, for messages that were taken and put back", async () => {
    const { toast, outside } = await region()
    const oldest = toast.show("First", { duration: 0 })
    const newest = toast.show("Second", { duration: 0 })
    toast.replaceChildren()
    await settled()
    expect(messages(toast)).toEqual([newest, oldest])

    outside.focus()
    closeOf(newest).focus()
    closeOf(newest).click()
    expect(document.activeElement).toBe(closeOf(oldest))
    closeOf(oldest).click()
    expect(document.activeElement).toBe(outside)
  })
  /*
   * The server's version of the region has a message of its own. idiomorph
   * matches an element without an id to the first one of the same tag in
   * the server's version, so the server's message must not land in the
   * node `show()` made: that one keeps its text and its timer, and the
   * server's is a node of its own with no timer, there until it is closed
   * or the server takes it away.
   */
  for (const [how, update] of [
    [
      "idiomorph morphs the region itself",
      (html: string) =>
        morph(document.getElementById("messages") as HTMLElement, html),
    ],
    [
      "idiomorph morphs the page around the region",
      (html: string) =>
        morph(
          document.getElementById("page") as HTMLElement,
          `<div id="page"><p>Routes</p>${html}</div>`,
        ),
    ],
  ] as const)
    it(`keeps its own message apart from one the server writes, when ${how}`, async () => {
      const DURATION = 400
      mount(PAGE)
      await customElements.whenDefined("lt-toast")
      await waitForPaint()
      const toast = document.querySelector("lt-toast") as LtToast
      // The pointer away from where the message appears: an earlier test
      // may have left it there, and a message under it is held.
      await userEvent.hover(document.querySelector("#page p") as HTMLElement)
      // The test's own clock, so the message's timer cannot run out while
      // the morph and the frames after it take their time on a busy machine.
      vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "performance"],
      })
      try {
        const own = toast.show("Relay 14 is back", { duration: DURATION })

        update(
          `<lt-toast id="messages" ${attr(ltToast().host)}>${written("Relay 9 refused")}</lt-toast>`,
        )
        await settled()

        const theirs = messages(toast).find((message) => message !== own)
        expect(
          own.querySelector("span")?.textContent,
          "the text of show()'s message",
        ).toBe("Relay 14 is back")
        expect(
          theirs?.querySelector("span")?.textContent,
          "the server's message",
        ).toBe("Relay 9 refused")
        expect(messages(toast), "both in the region").toHaveLength(2)

        vi.advanceTimersByTime(DURATION * 2)
        await settled()
        expect(texts(toast), "after the duration of show()'s message").toEqual([
          "Relay 9 refused",
        ])

        // The server takes its message away, and it stays away.
        update(`<lt-toast id="messages" ${attr(ltToast().host)}></lt-toast>`)
        await settled()
        vi.advanceTimersByTime(DURATION * 2)
        await settled()
        expect(texts(toast), "after the server took its message").toEqual([])
      } finally {
        vi.useRealTimers()
      }
    })
})

/*
 * A message's clock stops while the user is in it, with the pointer or the
 * focus, and runs again when both have left. An update that takes the
 * message out of the region while the user is in it gives no word of the
 * user leaving: removing an element sends neither `focusout` nor
 * `mouseleave`. The component puts its own message back, and the clock
 * must then run again as soon as the user is no longer in it.
 */
describe("lt-toast and a message the user was in when an update took it", () => {
  beforeAll(() => {
    defineLtToast()
  })

  const SERVED = `<lt-toast id="messages" ${attr(ltToast().host)}></lt-toast>`
  const PAGE = `<div id="page"><p>Routes</p>${SERVED}<button id="elsewhere" type="button">Elsewhere</button></div>`
  const DURATION = 300
  const messages = () => [...document.querySelectorAll(".lt-toast__message")]
  /*
   * The test's own clock for the message's timer, which polls with
   * `setTimeout` and measures with `performance.now()`. On the machine's
   * clock a busy machine let the timer run on through a step through
   * Playwright or a late frame, or held a timeout back past the wait. The
   * frames are the browser's own, and so are the pointer and the focus.
   */
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  const wait = async (ms: number) => {
    vi.advanceTimersByTime(ms)
  }
  async function settled() {
    for (let frame = 0; frame < 3; frame++) await waitForPaint()
  }
  async function served(duration = DURATION) {
    mount(PAGE)
    await customElements.whenDefined("lt-toast")
    await waitForPaint()
    const toast = document.querySelector("lt-toast") as LtToast
    const message = toast.show("Route saved", { duration })
    return {
      toast,
      message,
      close: message.querySelector(".lt-toast__close") as HTMLButtonElement,
      elsewhere: document.getElementById("elsewhere") as HTMLButtonElement,
    }
  }

  /*
   * The updates that take the message. Not Datastar: it knows
   * `data-ignore-morph`, which the builder function writes on the region,
   * and never takes the message. The two take it the same way, so the
   * longer cases below run with the first alone.
   */
  const UPDATES: Record<string, () => void> = {
    "idiomorph morphs the region itself": () =>
      morph(document.getElementById("messages") as HTMLElement, SERVED),
    "idiomorph morphs the page around the region": () =>
      morph(document.getElementById("page") as HTMLElement, PAGE),
  }
  const [FIRST] = Object.entries(UPDATES)
  /*
   * How long a message lasts when the pointer is what holds it: the pointer
   * reaches it by a step through Playwright after `show()`, which on a busy
   * machine took longer than the short duration.
   */
  const POINTER = 800
  const durationFor = (what: string) =>
    what === "the pointer" ? POINTER : DURATION
  const IN_IT: Record<
    string,
    {
      enter: (parts: Awaited<ReturnType<typeof served>>) => Promise<void>
      leave: (parts: Awaited<ReturnType<typeof served>>) => Promise<void>
    }
  > = {
    "the focus": {
      enter: async ({ close }) => close.focus(),
      leave: async ({ elsewhere }) => elsewhere.focus(),
    },
    "the pointer": {
      enter: async ({ message }) => userEvent.hover(message),
      leave: async ({ elsewhere }) => userEvent.hover(elsewhere),
    },
  }

  for (const [how, update] of Object.entries(UPDATES))
    for (const [what, user] of Object.entries(IN_IT)) {
      it(`times out after ${how} took it with ${what} in it, once ${what} is no longer in it`, async () => {
        const duration = durationFor(what)
        const parts = await served(duration)
        await user.enter(parts)
        await wait(duration * 1.5)
        expect(messages(), "held while the user is in it").toEqual([
          parts.message,
        ])

        update()
        await settled()
        expect(messages(), "the message is back").toEqual([parts.message])
        await user.leave(parts)

        await wait(duration * 2)
        await settled()
        expect(messages(), "the message after its time").toEqual([])
      })
    }

  for (const [how, update] of [FIRST])
    for (const [what, user] of Object.entries(IN_IT)) {
      it(`stays held after ${how} took it, when ${what} is in it again`, async () => {
        // Between the put-back and the user being in the message again the
        // clock may run, and a leave and an enter by the pointer are two
        // steps through Playwright, which on a busy machine took longer than
        // a short duration. Long enough for them, and the hold is what is
        // asked about.
        const duration = what === "the pointer" ? DURATION * 4 : DURATION
        const parts = await served(duration)
        await user.enter(parts)
        update()
        await settled()
        expect(messages(), "the message is back").toEqual([parts.message])
        // The user is in the message that came back.
        await user.leave(parts)
        await user.enter(parts)

        await wait(duration * 1.5)
        expect(messages(), "held while the user is in it").toEqual([
          parts.message,
        ])
        await user.leave(parts)
        await wait(duration * 1.5)
        await settled()
        expect(messages(), "the message after its time").toEqual([])
      })
    }

  /*
   * The pointer resting on the message through the update, without moving.
   * The browser says nothing about the pointer while the message is out and
   * back, and `:hover` is not on the message that came back until the next
   * frames: the pointer is in it all the same.
   */
  for (const [how, update] of [FIRST])
    it(`stays held when ${how} took it from under a pointer that did not move`, async () => {
      const parts = await served(POINTER)
      await userEvent.hover(parts.message)
      update()
      await settled()
      expect(messages(), "the message is back").toEqual([parts.message])

      await wait(POINTER * 2)
      expect(messages(), "held under the pointer").toEqual([parts.message])

      await userEvent.hover(parts.elsewhere)
      await wait(POINTER * 2)
      await settled()
      expect(messages(), "the message after its time").toEqual([])
    })

  /*
   * The clock only runs again when the user has left the message, and then
   * from the start: after the pointer leaves, the message stays for its
   * whole duration, however long the pointer rested on it before. A second
   * long, so the steps through Playwright are small beside it.
   */
  const LONG = 1000

  for (const [how, update] of [FIRST])
    for (const [resting, rest] of [
      ["longer than its time", 1.5],
      ["a little less than its time", 0.85],
    ] as const)
      it(`gives the message its whole time after the pointer leaves, when ${how} took it from under the pointer, resting ${resting}`, async () => {
        const parts = await served(LONG)
        await userEvent.hover(parts.message)
        update()
        await settled()
        expect(messages(), "the message is back").toEqual([parts.message])
        // Resting on it for a while, without moving.
        await wait(LONG * rest)
        expect(messages(), "held under the pointer").toEqual([parts.message])

        await userEvent.hover(parts.elsewhere)
        await wait(LONG * 0.6)
        expect(
          messages(),
          "the message a little past half its time after the pointer left",
        ).toEqual([parts.message])
        await wait(LONG * 0.9)
        await settled()
        expect(messages(), "the message after its time").toEqual([])
      })

  /*
   * A message the pointer rests on, while an older one runs out. The
   * region stands in the bottom corner with the newest message on top, so
   * when the older one goes, the one above it moves down from under the
   * pointer, which has not moved. The message that slid away is no longer
   * under the pointer, and goes in its time.
   */
  it("lets a message go that slid from under a resting pointer when an older one went", async () => {
    mount(PAGE)
    await customElements.whenDefined("lt-toast")
    await waitForPaint()
    const toast = document.querySelector("lt-toast") as LtToast
    const older = toast.show("Route saved", { duration: LONG * 0.8 })
    const newer = toast.show("Runner assigned", { duration: LONG })
    await settled()
    const box = newer.getBoundingClientRect()
    expect(
      older.getBoundingClientRect().top,
      "the older message is below the newer one",
    ).toBeGreaterThan(box.top)
    await userEvent.hover(newer)

    // The older one runs out, and the newer one moves down.
    await wait(LONG * 1.2)
    await settled()
    expect(messages(), "the newer message, held under the pointer").toEqual([
      newer,
    ])
    const moved = newer.getBoundingClientRect()
    const pointer = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    expect(
      pointer.y >= moved.top && pointer.y <= moved.bottom,
      "the newer message is still under where the pointer rests",
    ).toBe(false)
    // The browser takes `:hover` off the message that moved in frames of
    // its own: WebKit some frames later than Chromium. The clock is the
    // test's, so it waits for them on the browser's.
    for (let frame = 0; frame < 120 && newer.matches(":hover"); frame++)
      await waitForPaint()
    expect(
      newer.matches(":hover"),
      "the browser sees the pointer is not on it",
    ).toBe(false)

    await wait(LONG * 2)
    await settled()
    expect(messages(), "the message after its time").toEqual([])
  })

  /*
   * The region itself taken out of the page and put back, as a framework
   * moving it does, with the pointer on a message. The message is the
   * same, in the same region, and goes once the pointer has left it.
   */
  it("lets a message go after the pointer leaves it, when the region was taken out and put back under the pointer", async () => {
    const parts = await served(LONG)
    await userEvent.hover(parts.message)
    const region = parts.toast
    const place = document.createComment("the region")
    region.replaceWith(place)
    await settled()
    place.replaceWith(region)
    await settled()
    expect(messages(), "the message is back").toEqual([parts.message])

    await userEvent.hover(parts.elsewhere)
    await wait(LONG * 2)
    await settled()
    expect(messages(), "the message after its time").toEqual([])
  })
})

/*
 * The close button works however the app handles clicks in the message.
 * The component listens on the region, and a handler that stops the click
 * on its way up from the message left the button dead.
 */
describe("lt-toast and an app that stops a click in the message", () => {
  beforeAll(() => {
    defineLtToast()
  })

  const STOPPERS: Record<string, (message: HTMLElement) => void> = {
    "on the message": (message) =>
      message.addEventListener("click", (event) => event.stopPropagation()),
    "on the close button": (message) =>
      message
        .querySelector(".lt-toast__close")
        ?.addEventListener("click", (event) => event.stopPropagation()),
    "on the text": (message) =>
      message
        .querySelector("span")
        ?.addEventListener("click", (event) => event.stopPropagation()),
  }

  for (const [where, stop] of Object.entries(STOPPERS))
    it(`closes the message on its close button with a handler that stops the click ${where}`, async () => {
      mount(`<lt-toast ${attr(ltToast().host)}></lt-toast>`)
      const toast = await paint()
      const message = toast.show("Route saved", { duration: 0 })
      stop(message)

      await userEvent.click(
        message.querySelector(".lt-toast__close") as HTMLElement,
      )
      await waitForPaint()

      expect(toast.querySelectorAll(".lt-toast__message")).toHaveLength(0)
    })
})

/*
 * What the clock does at its edges: a page in quirks mode, the release of
 * a hold between two looks, and a message meant to stay.
 */
describe("lt-toast and the edges of its clock", () => {
  beforeAll(() => {
    defineLtToast()
  })

  const DURATION = 1000
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

  /*
   * A page without a doctype is in quirks mode, where `:hover` alone never
   * matches an element that is not a link. The message must stay under a
   * resting pointer there too. The page is a frame of its own, with this
   * file's stylesheets, and the component loaded into it and registered
   * there, so it is that page's own element.
   */
  it("keeps a message under a resting pointer in a page in quirks mode", async () => {
    const styles = [...document.querySelectorAll("style")]
      .map((style) => `<style>${style.textContent}</style>`)
      .join("")
    const frame = document.createElement("iframe")
    frame.style.cssText = "inline-size: 600px; block-size: 400px; border: 0"
    // From a blob and not `srcdoc`: a `srcdoc` document is never in quirks
    // mode, whatever it holds.
    const url = URL.createObjectURL(
      new Blob(
        [
          `<html><head>${styles}</head><body><button id="other">Other</button><lt-toast></lt-toast></body></html>`,
        ],
        { type: "text/html" },
      ),
    )
    frame.src = url
    const loaded = new Promise((done) =>
      frame.addEventListener("load", done, { once: true }),
    )
    document.body.append(frame)
    await loaded
    try {
      const view = frame.contentWindow as Window & {
        eval: (code: string) => unknown
      }
      const doc = frame.contentDocument as Document
      expect(doc.compatMode, "the frame is in quirks mode").toBe("BackCompat")
      const module = (await view.eval(
        `import(${JSON.stringify(new URL("./lt-toast.ts", import.meta.url).href)})`,
      )) as { defineLtToast: () => void }
      module.defineLtToast()
      await view.customElements.whenDefined("lt-toast")
      const toast = doc.querySelector("lt-toast") as LtToast
      const message = toast.show("Saved", { duration: DURATION })
      // Focus holds the message until the pointer is on it. The clock is
      // the frame's own, which the test cannot fake, and with the whole
      // suite running Playwright took longer than the second to move the
      // pointer: the message had gone before the pointer got there.
      ;(message.querySelector("button") as HTMLElement).focus()
      await waitForPaint()

      // The pointer on the frame, where the message stands in it: the
      // pointer cannot be sent to an element of another document.
      const box = message.getBoundingClientRect()
      await userEvent.hover(frame, {
        position: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
      })
      ;(doc.getElementById("other") as HTMLElement).focus()
      expect(message.matches(":focus-within"), "no focus holds it").toBe(false)
      // The pointer is on it: `:hover` with a class before it is not under
      // the quirk, and matches.
      await waitForPaint()
      expect(
        message.matches(".lt-toast__message:hover"),
        "the pointer is on the message",
      ).toBe(true)
      await wait(DURATION * 2.5)
      expect(
        toast.querySelectorAll(".lt-toast__message").length,
        "the message under the pointer",
      ).toBe(1)
    } finally {
      frame.remove()
      URL.revokeObjectURL(url)
    }
  })

  /*
   * Its whole time after the release, not from the last time the hold was
   * seen. The clock looks four times a second; a hold released just before
   * a look was seen a quarter of a second before, and counting from there
   * took that off the time. Released at 1.24 seconds, so the last look
   * that saw it is the one at 1 second: today the message goes about 0.76
   * seconds after the release, and with the whole time at least a second.
   */
  it("gives a message its whole time from the moment the focus leaves it", async () => {
    mount(`<button id="other">Other</button><lt-toast></lt-toast>`)
    const toast = await paint()
    const message = toast.show("Saved", { duration: DURATION })
    const close = message.querySelector("button") as HTMLElement
    close.focus()
    const shown = () => toast.querySelectorAll(".lt-toast__message").length

    await wait(DURATION * 1.24)
    expect(shown(), "held with the focus in it").toBe(1)
    ;(document.getElementById("other") as HTMLElement).focus()

    await wait(DURATION * 0.9)
    expect(shown(), "still there 0.9 of its time after the focus left").toBe(1)
    await wait(DURATION * 0.6)
    await waitForPaint()
    expect(shown(), "gone once its time has passed").toBe(0)
  })

  /*
   * A duration as text, as a Datastar expression or `dataset` gives it.
   * Before the clock asked the browser, `"300"` was compared and timed as
   * the number it reads as, and the message went; what does not read as a
   * time above zero kept the message.
   */
  for (const [duration, goes] of [
    ["300", true],
    ["abc", false],
    ["0", false],
    [Number.NaN, false],
    [-300, false],
  ] as const)
    it(`${goes ? "lets a message go" : "keeps a message"} shown with the duration ${typeof duration === "string" ? JSON.stringify(duration) : String(duration)}`, async () => {
      mount(`<lt-toast></lt-toast>`)
      const toast = await paint()
      toast.show("Saved", { duration: duration as unknown as number })
      await wait(900)
      await waitForPaint()
      expect(toast.querySelectorAll(".lt-toast__message").length).toBe(
        goes ? 0 : 1,
      )
    })

  it("keeps a message with a duration that never ends, until it is dismissed", async () => {
    mount(`<lt-toast></lt-toast>`)
    const toast = await paint()
    const message = toast.show("Saved", { duration: Number.POSITIVE_INFINITY })
    const shown = () => toast.querySelectorAll(".lt-toast__message").length

    await wait(DURATION)
    expect(shown(), "the message after a while").toBe(1)
    toast.dismiss(message)
    await waitForPaint()
    expect(shown(), "after dismiss()").toBe(0)
  })
})

/*
 * The React recipe on the toast page: `defineLtToast()` when the app starts,
 * and `<lt-toast {...lt.toast().host} />` rendered on the server. The status
 * element was made when the region connected, before React hydrated it, and
 * React found a child it had not rendered: "Hydration failed", and the tree
 * was made again on the client.
 */
describe("lt-toast in React, rendered on the server", () => {
  beforeAll(() => {
    defineLtToast()
  })

  it("hydrates without a mismatch, and announces a message shown afterwards", async () => {
    const App = () =>
      h(
        "main",
        null,
        h("p", null, "Routes"),
        h("lt-toast", { id: "messages", ...ltReact.toast().host }),
      )
    const surface = mount(renderToString(h(App)))
    await waitForPaint()

    const faults: unknown[] = []
    const root = hydrateRoot(surface, h(App), {
      onRecoverableError: (error) => faults.push(error),
    })
    onTestFinished(() => root.unmount())
    for (let frame = 0; frame < 3; frame++) await waitForPaint()
    expect(faults.map(String)).toEqual([])

    const toast = document.getElementById("messages") as LtToast
    toast.show("Relay 14 is back", { duration: 0 })
    await vi.waitFor(() =>
      expect(toast.querySelector('[role="status"]')?.textContent?.trim()).toBe(
        "Relay 14 is back",
      ),
    )
  })
})

describe("lt-toast, copied status elements and a clock that stands still", () => {
  beforeAll(() => defineLtToast())
  afterEach(() => vi.useRealTimers())

  it("adopts the first of two copied status elements and removes the other", async () => {
    const copy = (id: string) =>
      `<div class="lt-toast__status" id="${id}" role="status" aria-live="polite" aria-atomic="false"><p>Old</p></div>`
    mount(
      `<lt-toast id="r" ${attr(ltToast().host)}>${copy("a")}${copy("b")}</lt-toast>`,
    )
    await customElements.whenDefined("lt-toast")
    await waitForPaint()
    const region = document.getElementById("r") as LtToast
    await new Promise((done) => setTimeout(done, 50))
    expect(
      [...region.querySelectorAll(".lt-toast__status")].map((n) => [
        n.id,
        n.textContent,
      ]),
    ).toEqual([["a", ""]])
  })

  it("runAllTimers ends when only setTimeout is faked", async () => {
    mount(`<lt-toast id="r" ${attr(ltToast().host)}></lt-toast>`)
    await customElements.whenDefined("lt-toast")
    await waitForPaint()
    const region = document.getElementById("r") as LtToast
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    region.show("One", { duration: 0 })
    expect(() => vi.runAllTimers()).not.toThrow()
    expect(region.querySelector(".lt-toast__status")?.children.length).toBe(0)
  })
})

// A thick stripe in the status colour along one edge is what generated
// pages are known by. A message with a status has that family's surface
// and a thin edge of it, and one without has the page's surface.
describe("the look of a message", () => {
  for (const [colour, surface, border] of [
    [
      undefined,
      "--lt-color-neutral-canvas",
      "--lt-color-neutral-border-subtle",
    ],
    ["success", "--lt-color-success-surface", "--lt-color-success-border"],
    ["warning", "--lt-color-warning-surface", "--lt-color-warning-border"],
    ["danger", "--lt-color-danger-surface", "--lt-color-danger-border"],
  ] as const) {
    it(`has one thin edge all round and its surface (${colour ?? "no colour"})`, () => {
      mount(
        `<div class="lt-toast__message" id="look"${colour ? ` data-color="${colour}"` : ""}><span>Relay 14 is back.</span></div>`,
      )
      const style = getComputedStyle(document.getElementById("look") as Element)

      expect(style.backgroundColor).toBe(color(surface))
      for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
        expect(style[`border${side}Width`]).toBe("1px")
        expect(style[`border${side}Color`]).toBe(color(border))
      }
    })
  }

  it("has a stripe as wide as --lt-toast-accent", () => {
    mount(
      `<div class="lt-toast__message" id="look" data-color="danger" style="--lt-toast-accent: 4px"><span>Sector 9 is dark.</span></div>`,
    )
    const style = getComputedStyle(document.getElementById("look") as Element)

    expect(style.borderInlineStartWidth).toBe("4px")
    expect(style.borderInlineEndWidth).toBe("1px")
  })
})
